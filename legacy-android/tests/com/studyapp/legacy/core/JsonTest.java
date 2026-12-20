package com.studyapp.legacy.core;

import java.util.Map;

public final class JsonTest {
    private JsonTest() {}

    public static int run() {
        int failures = 0;
        failures += TestSupport.run("Json 解析对象、数组、转义与数字", new TestSupport.Case() {
            public void run() {
                Object parsed = Json.parse("{\"a\":1,\"b\":[true,false,null,\"x\\n\\u4e2d\"],\"c\":1.5}");
                Map<String, Object> map = TestSupport.asMap(parsed);
                TestSupport.assertEquals(1L, map.get("a"), "整数解析为 Long");
                TestSupport.assertEquals("x\n中", TestSupport.asList(map.get("b")).get(3), "转义解析");
                TestSupport.assertEquals(1.5, map.get("c"), "小数解析");
            }
        });
        failures += TestSupport.run("Json 拒绝非法输入", new TestSupport.Case() {
            public void run() {
                TestSupport.assertThrows(new TestSupport.Case() {
                    public void run() {
                        Json.parse("{a:1}");
                    }
                }, "非法 JSON 拒绝");
                TestSupport.assertThrows(new TestSupport.Case() {
                    public void run() {
                        Json.parse("{\"a\":1} trailing");
                    }
                }, "尾部多余内容拒绝");
            }
        });
        failures += TestSupport.run("Json 序列化与深比较忽略对象键顺序", new TestSupport.Case() {
            public void run() {
                Map<String, Object> left = TestSupport.map("a", 1L, "b", TestSupport.list("x", 2L));
                Map<String, Object> right = TestSupport.map("b", TestSupport.list("x", 2L), "a", 1L);
                TestSupport.assertTrue(Json.deepEquals(left, right), "对象键顺序不影响比较");
                String text = Json.stringify(left);
                TestSupport.assertTrue(Json.deepEquals(left, Json.parse(text)), "序列化后可解析回来");
            }
        });
        return failures;
    }
}
