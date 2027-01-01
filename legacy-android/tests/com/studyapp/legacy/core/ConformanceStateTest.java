package com.studyapp.legacy.core;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** 直接用仓库 conformance/vectors/learning-state.json 验证学习状态文件解析/序列化。 */
public final class ConformanceStateTest {
    private ConformanceStateTest() {}

    public static int run(String vectorsDir) throws Exception {
        int failures = 0;
        Object root = Json.parse(TestSupport.readText(vectorsDir + "/learning-state.json"));
        List<Object> cases = TestSupport.asList(TestSupport.asMap(root).get("cases"));
        for (Object rawCase : cases) {
            final Map<String, Object> item = TestSupport.asMap(rawCase);
            final String id = (String) item.get("id");
            final String kind = (String) item.get("kind");
            if (item.containsKey("requires")) {
                // requires 声明可选能力（如 settings.plan）。旧端不实现这些能力：
                // 读时忽略、写回丢弃，所以这里显式跳过，而不是假装通过。
                System.out.println("SKIP 学习状态向量 " + id + "（需要能力 " + item.get("requires") + "）");
                continue;
            }
            final Map<String, Object> input = TestSupport.asMap(item.get("input"));
            if ("learning-state-parse".equals(kind)) {
                failures += TestSupport.run("学习状态向量 " + id, new TestSupport.Case() {
                    public void run() {
                        String text = inputText(input);
                        LearningStateFile file = LearningStateFile.parse(text);
                        TestSupport.assertJsonEquals(TestSupport.asMap(item.get("expect")), project(file), id);
                    }
                });
            } else if ("learning-state-invalid".equals(kind)) {
                failures += TestSupport.run("学习状态向量拒绝 " + id, new TestSupport.Case() {
                    public void run() {
                        final String text = inputText(input);
                        TestSupport.assertThrows(new TestSupport.Case() {
                            public void run() {
                                LearningStateFile.parse(text);
                            }
                        }, id);
                    }
                });
            } else if ("learning-state-serialize".equals(kind)) {
                failures += TestSupport.run("学习状态序列化向量 " + id, new TestSupport.Case() {
                    public void run() {
                        Object options = input.get("options");
                        String serialized = LearningStateFile.serializeFromValues(
                            input.get("state"), input.get("pack"), options);
                        Object actual = Json.parse(serialized);
                        TestSupport.assertJsonEquals(TestSupport.asMap(item.get("expect")), actual, id);
                    }
                });
            } else if ("learning-state-serialize-invalid".equals(kind)) {
                failures += TestSupport.run("学习状态序列化向量拒绝 " + id, new TestSupport.Case() {
                    public void run() {
                        final Object options = input.get("options");
                        final Object state = input.get("state");
                        final Object pack = input.get("pack");
                        TestSupport.assertThrows(new TestSupport.Case() {
                            public void run() {
                                LearningStateFile.serializeFromValues(state, pack, options);
                            }
                        }, id);
                    }
                });
            } else {
                // 其余向量（review-record、merge 等）属于现代端/后续工单，本工单不执行。
            }
        }
        return failures;
    }

    private static String inputText(Map<String, Object> input) {
        if (input.containsKey("jsonText")) {
            return (String) input.get("jsonText");
        }
        Object file = input.get("file");
        return file instanceof String ? (String) file : Json.stringify(file);
    }

    static Map<String, Object> project(LearningStateFile file) {
        Map<String, Object> out = new LinkedHashMap<String, Object>();
        out.put("pack", TestSupport.map("id", file.packId, "version", file.packVersion));
        out.put("exportedAt", file.exportedAt);
        Map<String, Object> state = new LinkedHashMap<String, Object>();
        state.put("schema", "study-app/state@1");
        List<Object> reviews = new ArrayList<Object>();
        for (LearningStateFile.Review review : file.reviews) {
            reviews.add(TestSupport.map(
                "unitId", review.unitId,
                "reviewedAt", review.reviewedAt,
                "rating", review.rating));
        }
        state.put("reviews", reviews);
        List<Object> errors = new ArrayList<Object>();
        if (file.characterErrors != null) {
            for (LearningStateFile.CharacterError error : file.characterErrors) {
                errors.add(TestSupport.map(
                    "sentenceUnitId", error.sentenceUnitId,
                    "charIndex", Long.valueOf(error.charIndex),
                    "char", error.character,
                    "markedAt", error.markedAt));
            }
        }
        state.put("characterErrors", errors);
        if (file.walkPositions != null) {
            List<Object> positions = new ArrayList<Object>();
            for (LearningStateFile.WalkPosition position : file.walkPositions) {
                positions.add(TestSupport.map(
                    "workId", position.workId,
                    "unitId", position.unitId,
                    "updatedAt", position.updatedAt));
            }
            state.put("walkPositions", positions);
        }
        out.put("state", state);
        if (file.settings == null) {
            out.put("settings", null);
        } else {
            out.put("settings", TestSupport.map(
                "examDate", file.settings.examDate,
                "dailyCap", Long.valueOf(file.settings.dailyCap),
                "errorMarkingEnabled", Boolean.valueOf(file.settings.errorMarkingEnabled)));
        }
        return out;
    }
}
