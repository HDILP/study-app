package com.studyapp.legacy.core;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

public final class TestSupport {
    private TestSupport() {}

    public interface Case {
        void run() throws Exception;
    }

    public static int run(String name, Case testCase) {
        try {
            testCase.run();
            System.out.println("PASS " + name);
            return 0;
        } catch (Throwable error) {
            System.out.println("FAIL " + name + " :: " + error.getMessage());
            error.printStackTrace(System.out);
            return 1;
        }
    }

    public static void assertTrue(boolean condition, String message) {
        if (!condition) {
            throw new AssertionError(message);
        }
    }

    public static void assertFalse(boolean condition, String message) {
        assertTrue(!condition, message);
    }

    public static void assertEquals(Object expected, Object actual, String message) {
        if (expected == null ? actual != null : !expected.equals(actual)) {
            throw new AssertionError(message + "（期望 " + expected + "，实际 " + actual + "）");
        }
    }

    public static void assertJsonEquals(Object expected, Object actual, String message) {
        if (!Json.deepEquals(expected, actual)) {
            throw new AssertionError(message + "\n期望: " + Json.stringify(expected) + "\n实际: " + Json.stringify(actual));
        }
    }

    public static void assertThrows(Case action, String message) {
        try {
            action.run();
        } catch (RuntimeException expected) {
            assertTrue(expected.getMessage() != null && !expected.getMessage().isEmpty(), message + "：错误信息不能为空");
            return;
        } catch (Exception error) {
            throw new AssertionError(message + "：抛出了非预期异常 " + error);
        }
        throw new AssertionError(message + "：期望抛出错误但没有抛出");
    }

    public static String readText(String path) throws IOException {
        File file = new File(path);
        try (FileInputStream in = new FileInputStream(file)) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buffer = new byte[8192];
            int read;
            while ((read = in.read(buffer)) != -1) {
                out.write(buffer, 0, read);
            }
            return new String(out.toByteArray(), StandardCharsets.UTF_8);
        }
    }

    @SuppressWarnings("unchecked")
    /** 找一致性向量里的一个用例。 */
    public static Map<String, Object> findCase(Object root, String id) {
        List<Object> cases = asList(asMap(root).get("cases"));
        for (int i = 0; i < cases.size(); i++) {
            Map<String, Object> item = asMap(cases.get(i));
            if (id.equals(item.get("id"))) {
                return item;
            }
        }
        throw new AssertionError("找不到向量：" + id);
    }

    public static Map<String, Object> asMap(Object value) {
        return (Map<String, Object>) value;
    }

    @SuppressWarnings("unchecked")
    public static List<Object> asList(Object value) {
        return (List<Object>) value;
    }

    public static Map<String, Object> map(Object... pairs) {
        Map<String, Object> result = new LinkedHashMap<String, Object>();
        for (int i = 0; i < pairs.length; i += 2) {
            result.put((String) pairs[i], pairs[i + 1]);
        }
        return result;
    }

    public static List<Object> list(Object... items) {
        List<Object> result = new ArrayList<Object>();
        for (Object item : items) {
            result.add(item);
        }
        return result;
    }
}
