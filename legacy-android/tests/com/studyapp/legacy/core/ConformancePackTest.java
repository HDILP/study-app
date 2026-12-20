package com.studyapp.legacy.core;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** 直接用仓库 conformance/vectors/content-pack.json 验证纯 Java 内容包解析器。 */
public final class ConformancePackTest {
    private ConformancePackTest() {}

    public static int run(String vectorsDir) throws Exception {
        int failures = 0;
        Object root = Json.parse(TestSupport.readText(vectorsDir + "/content-pack.json"));
        List<Object> cases = TestSupport.asList(TestSupport.asMap(root).get("cases"));
        for (Object rawCase : cases) {
            final Map<String, Object> item = TestSupport.asMap(rawCase);
            final String id = (String) item.get("id");
            final String kind = (String) item.get("kind");
            final Map<String, Object> input = TestSupport.asMap(item.get("input"));
            if ("content-pack-valid".equals(kind)) {
                failures += TestSupport.run("内容包向量 " + id, new TestSupport.Case() {
                    public void run() {
                        String text = input.containsKey("jsonText")
                            ? (String) input.get("jsonText")
                            : Json.stringify(input.get("pack"));
                        ContentPack pack = ContentPack.parse(text);
                        TestSupport.assertJsonEquals(TestSupport.asMap(item.get("expect")), project(pack), id);
                    }
                });
            } else if ("content-pack-invalid".equals(kind)) {
                failures += TestSupport.run("内容包向量拒绝 " + id, new TestSupport.Case() {
                    public void run() {
                        final String text = input.containsKey("jsonText")
                            ? (String) input.get("jsonText")
                            : Json.stringify(input.get("pack"));
                        TestSupport.assertThrows(new TestSupport.Case() {
                            public void run() {
                                ContentPack.parse(text);
                            }
                        }, id);
                    }
                });
            } else {
                throw new AssertionError("未处理的内容包向量类型：" + kind);
            }
        }
        return failures;
    }

    static Map<String, Object> project(ContentPack pack) {
        Map<String, Object> out = new LinkedHashMap<String, Object>();
        out.put("id", pack.id);
        out.put("name", pack.name);
        out.put("version", pack.version);
        out.put("license", pack.license);
        List<Object> migrations = new ArrayList<Object>();
        for (ContentPack.Migration migration : pack.migrations) {
            migrations.add(TestSupport.map("from", migration.from, "to", migration.to));
        }
        out.put("migrations", migrations);
        List<Object> works = new ArrayList<Object>();
        for (ContentPack.Work work : pack.works) {
            Map<String, Object> projected = new LinkedHashMap<String, Object>();
            projected.put("id", work.id);
            projected.put("kind", work.kind);
            projected.put("sentenceCount", Long.valueOf(work.sentences.size()));
            projected.put("vocabularyCount", Long.valueOf(work.vocabulary == null ? 0 : work.vocabulary.size()));
            works.add(projected);
        }
        out.put("works", works);
        List<Object> units = new ArrayList<Object>();
        for (ResolvedUnit unit : ContentPack.listUnits(pack)) {
            units.add(TestSupport.map("unitId", unit.unitId, "kind", unit.kind));
        }
        out.put("units", units);
        return out;
    }
}
