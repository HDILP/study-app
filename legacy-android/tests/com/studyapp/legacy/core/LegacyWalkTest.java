package com.studyapp.legacy.core;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * 逐篇推进：顺序队列、译文提示、从位置继续与位置回退。
 *
 * 顺序与核心库一致：中文按句子，每句依次是句子、注释、翻译；英语按词条。
 */
public final class LegacyWalkTest {
    private static final String WORK = "chinese/bx1/u1/shu-dao-nan";
    private static final String WORDS = "english/yybx1/u1/words";
    private static final String PHRASES = "english/yybx1/u1/phrases";
    private static final String S1 = WORK + "/s1";
    private static final String S1A1 = WORK + "/s1.a1";
    private static final String S1T = WORK + "/s1.t";
    private static final String S2 = WORK + "/s2";
    private static final String S2A1 = WORK + "/s2.a1";

    private LegacyWalkTest() {}

    public static int run(String vectorsDir) throws Exception {
        int failures = 0;
        final Object root = Json.parse(TestSupport.readText(vectorsDir + "/content-pack.json"));
        final Map<String, Object> extended = findCase(root, "content-pack/valid/extended-chinese-english");
        final Map<String, Object> input = TestSupport.asMap(extended.get("input"));
        final ContentPack pack = ContentPack.parse(Json.stringify(input.get("pack")));
        final List<LegacySchedule.Unit> all = unitsOf(pack);

        failures += TestSupport.run("逐篇推进按句子、注释、翻译的顺序推进", new TestSupport.Case() {
            public void run() {
                List<LegacyWalk.Step> steps =
                    LegacyWalk.steps(unitsOfWork(all, WORK), new ArrayList<LearningStateFile.Review>());
                TestSupport.assertEquals(6, steps.size(), "《蜀道难》6 个复习单元");
                TestSupport.assertEquals(S1, steps.get(0).unit.unitId, "第一句排第一");
                TestSupport.assertEquals(S1A1, steps.get(1).unit.unitId, "第一句的注释紧随其后");
                TestSupport.assertEquals(S1 + ".a2", steps.get(2).unit.unitId, "第二条注释也在句后");
                TestSupport.assertEquals(S1T, steps.get(3).unit.unitId, "译文排在注释之后");
                TestSupport.assertEquals(S2, steps.get(4).unit.unitId, "第二句");
                TestSupport.assertEquals(S2A1, steps.get(5).unit.unitId, "第二句的注释在句后");

                List<LegacyWalk.Step> words =
                    LegacyWalk.steps(unitsOfWork(all, WORDS), new ArrayList<LearningStateFile.Review>());
                TestSupport.assertEquals(2, words.size(), "单词作品 2 个词条");
                TestSupport.assertEquals("english/yybx1/u1/w001", words.get(0).unit.unitId, "单词按词表顺序");
                TestSupport.assertEquals("english/yybx1/u1/w002", words.get(1).unit.unitId, "第二个单词");

                List<LegacyWalk.Step> phrases =
                    LegacyWalk.steps(unitsOfWork(all, PHRASES), new ArrayList<LearningStateFile.Review>());
                TestSupport.assertEquals(1, phrases.size(), "短语作品 1 个短语");
                TestSupport.assertEquals("english/yybx1/u1/p001", phrases.get(0).unit.unitId, "短语按词表顺序");
            }
        });

        failures += TestSupport.run("逐篇推进每第 3 次复习改用译文作提示", new TestSupport.Case() {
            public void run() {
                List<LearningStateFile.Review> two = new ArrayList<LearningStateFile.Review>();
                two.add(new LearningStateFile.Review(S1, "2026-12-20T01:00:00.000Z", "remember"));
                two.add(new LearningStateFile.Review(S1, "2026-12-20T02:00:00.000Z", "forgot"));
                LegacyWalk.Step beforeThird = LegacyWalk.steps(unitsOfWork(all, WORK), two).get(0);
                TestSupport.assertEquals(S1, beforeThird.unit.unitId, "第一句排第一");
                TestSupport.assertEquals(null, beforeThird.translationCue, "复习 2 次后仍用上一句或标题作者作提示");

                List<LearningStateFile.Review> three = new ArrayList<LearningStateFile.Review>(two);
                three.add(new LearningStateFile.Review(S1, "2026-12-20T03:00:00.000Z", "remember"));
                LegacyWalk.Step afterThird = LegacyWalk.steps(unitsOfWork(all, WORK), three).get(0);
                TestSupport.assertEquals("啊呀呀，多么高峻！", afterThird.translationCue, "复习 3 次后改用译文作提示");

                LegacyWalk.Step noTranslation =
                    LegacyWalk.steps(unitsOfWork(all, WORK), three).get(4);
                TestSupport.assertEquals(S2, noTranslation.unit.unitId, "第二句没有译文");
                TestSupport.assertEquals(null, noTranslation.translationCue, "没有译文的句子不换提示");
            }
        });

        failures += TestSupport.run("逐篇推进从上次停留的单元原地继续", new TestSupport.Case() {
            public void run() {
                List<LearningStateFile.WalkPosition> positions = new ArrayList<LearningStateFile.WalkPosition>();
                positions.add(new LearningStateFile.WalkPosition(WORK, S2, "2026-12-20T04:00:00.000Z"));
                LegacyWalk.Session session = LegacyWalk.Session.start(
                    unitsOfWork(all, WORK), new ArrayList<LearningStateFile.Review>(), positions);
                TestSupport.assertEquals(S2, session.current().unit.unitId, "从上次停留的句子开始");
                TestSupport.assertEquals(4, session.index(), "下标落在第二句上");
                TestSupport.assertEquals(6, session.size(), "队列长度不变");
            }
        });

        failures += TestSupport.run("推进位置失效时按回退规则处理", new TestSupport.Case() {
            public void run() {
                List<LearningStateFile.WalkPosition> gone = new ArrayList<LearningStateFile.WalkPosition>();
                gone.add(new LearningStateFile.WalkPosition(WORK, WORK + "/s9", "2026-12-20T04:00:00.000Z"));
                LegacyWalk.Session fallback = LegacyWalk.Session.start(
                    unitsOfWork(all, WORK), new ArrayList<LearningStateFile.Review>(), gone);
                TestSupport.assertEquals(S1, fallback.current().unit.unitId, "单元消失时从第一个单元开始");
                TestSupport.assertEquals(0, fallback.index(), "回退到下标 0");

                List<LearningStateFile.WalkPosition> mixed = new ArrayList<LearningStateFile.WalkPosition>();
                mixed.add(new LearningStateFile.WalkPosition(WORK, S2, "2026-12-20T04:00:00.000Z"));
                mixed.add(new LearningStateFile.WalkPosition(WORK, WORK + "/s9", "2026-12-20T05:00:00.000Z"));
                LegacyWalk.Session mixedSession = LegacyWalk.Session.start(
                    unitsOfWork(all, WORK), new ArrayList<LearningStateFile.Review>(), mixed);
                TestSupport.assertEquals(S2, mixedSession.current().unit.unitId, "只剩仍存在的那条位置可用");
                TestSupport.assertEquals(4, mixedSession.index(), "落在第二句上");
            }
        });

        failures += TestSupport.run("评分不改变位置，翻到下一个单元才推进", new TestSupport.Case() {
            public void run() {
                List<LearningStateFile.WalkPosition> positions = new ArrayList<LearningStateFile.WalkPosition>();
                positions.add(new LearningStateFile.WalkPosition(WORK, S1, "2026-12-20T04:00:00.000Z"));
                LegacyWalk.Session session = LegacyWalk.Session.start(
                    unitsOfWork(all, WORK), new ArrayList<LearningStateFile.Review>(), positions);
                TestSupport.assertEquals(S1, session.current().unit.unitId, "从第一句开始");
                TestSupport.assertTrue(session.hasNext(), "还有下一个单元");
                TestSupport.assertEquals(S1A1, session.next().unit.unitId, "下一个单元是第一条注释");
                TestSupport.assertEquals(S1A1, session.current().unit.unitId, "展示的单元随之推进");
                TestSupport.assertEquals(1, session.index(), "下标前进一格");
            }
        });

        failures += TestSupport.run("推进位置随学习状态导出带回", new TestSupport.Case() {
            public void run() {
                List<LearningStateFile.WalkPosition> positions = new ArrayList<LearningStateFile.WalkPosition>();
                positions.add(new LearningStateFile.WalkPosition(WORK, S1A1, "2026-12-20T04:00:00.000Z"));
                LegacyWalk.Session session = LegacyWalk.Session.start(
                    unitsOfWork(all, WORK), new ArrayList<LearningStateFile.Review>(), positions);
                String unitId = session.current().unit.unitId;

                String metaValue = WalkPositionStore.encode(
                    new LearningStateFile.WalkPosition(WORK, unitId, "2026-12-20T04:00:00.000Z"));
                LearningStateFile.WalkPosition stored = WalkPositionStore.decode(WORK, metaValue);
                TestSupport.assertEquals(unitId, stored.unitId, "位置经 meta 键值表读回不丢");

                LearningStateFile.StudyState state = new LearningStateFile.StudyState();
                state.reviews = new ArrayList<LearningStateFile.Review>();
                state.walkPositions = new ArrayList<LearningStateFile.WalkPosition>();
                state.walkPositions.add(stored);
                String exported = LearningStateFile.serialize(
                    state, "gaokao-2026", "2026.1", "2026-12-20T04:05:00.000Z", null);
                LearningStateFile again = LearningStateFile.parse(exported);
                TestSupport.assertEquals(1, again.walkPositions.size(), "导出文件带回一条推进位置");
                TestSupport.assertEquals(WORK, again.walkPositions.get(0).workId, "位置带作品 id");
                TestSupport.assertEquals(unitId, again.walkPositions.get(0).unitId, "位置带复习单元 id");
                TestSupport.assertEquals("2026-12-20T04:00:00.000Z", again.walkPositions.get(0).updatedAt, "位置带时间戳");
            }
        });

        return failures;
    }

    private static List<LegacySchedule.Unit> unitsOf(ContentPack pack) {
        List<LegacySchedule.Unit> units = new ArrayList<LegacySchedule.Unit>();
        List<ResolvedUnit> resolved = ContentPack.listUnits(pack);
        for (int i = 0; i < resolved.size(); i++) {
            ResolvedUnit unit = resolved.get(i);
            units.add(new LegacySchedule.Unit(
                unit.unitId, unit.workId, unit.kind, unit.anchor, i,
                unit.prompt, unit.answer, unit.hint, unit.sentenceUnitId));
        }
        return units;
    }

    private static List<LegacySchedule.Unit> unitsOfWork(List<LegacySchedule.Unit> units, String workId) {
        List<LegacySchedule.Unit> result = new ArrayList<LegacySchedule.Unit>();
        for (LegacySchedule.Unit unit : units) {
            if (unit.workId.equals(workId)) {
                result.add(unit);
            }
        }
        return result;
    }

    private static Map<String, Object> findCase(Object root, String id) {
        List<Object> cases = TestSupport.asList(TestSupport.asMap(root).get("cases"));
        for (Object raw : cases) {
            Map<String, Object> item = TestSupport.asMap(raw);
            if (id.equals(item.get("id"))) {
                return item;
            }
        }
        throw new AssertionError("找不到向量：" + id);
    }
}
