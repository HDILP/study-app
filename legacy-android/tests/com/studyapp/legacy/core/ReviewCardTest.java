package com.studyapp.legacy.core;

/** 复习卡片提示与挖空展示测试（纯 Java，不依赖 Android API）。 */
public final class ReviewCardTest {
    private ReviewCardTest() {}

    public static int run() {
        int failures = 0;
        failures += TestSupport.run("挖空保留标点与空格、等长掩码", new TestSupport.Case() {
            public void run() {
                TestSupport.assertEquals("＿＿＿，＿＿＿＿！", Cloze.mask("噫吁嚱，危乎高哉！"), "整句挖空保留标点");
                TestSupport.assertEquals("＿＿； ＿＿", Cloze.mask("放弃； 抛弃"), "保留分号与空格");
                TestSupport.assertEquals("＿＿＿＿＿＿＿ ＿＿＿＿", Cloze.mask("abandon word"), "全角掩码保留空格");
                TestSupport.assertEquals("_______ ____", Cloze.maskEnglish("abandon word"), "英文答案半角掩码保留空格");
                TestSupport.assertEquals("____ ___", Cloze.maskEnglish("take off"), "英文短语半角掩码保留空格");
                TestSupport.assertEquals("", Cloze.maskEnglish(""), "英文空串");
                TestSupport.assertEquals("", Cloze.maskEnglish(null), "英文 null 安全");
                TestSupport.assertEquals("", Cloze.mask(""), "空串");
                TestSupport.assertEquals("", Cloze.mask(null), "null 安全");
                String source = "啊呀呀，多么高峻！";
                String masked = Cloze.mask(source);
                TestSupport.assertEquals(source.codePointCount(0, source.length()),
                    masked.codePointCount(0, masked.length()), "掩码与原文码点数相等");
                TestSupport.assertFalse(masked.contains("高"), "不得包含原文文字");
            }
        });

        failures += TestSupport.run("句子单元：提示用标题作者/上一句，答案整句挖空", new TestSupport.Case() {
            public void run() {
                LegacySchedule.Unit first = new LegacySchedule.Unit(
                    "chinese/bx1/u1/shu-dao-nan/s1", "chinese/bx1/u1/shu-dao-nan",
                    "sentence", "s1", 0, "噫吁嚱，危乎高哉！", "噫吁嚱，危乎高哉！",
                    "蜀道难 李白", null);
                ReviewCard card = ReviewCard.forUnit(first);
                TestSupport.assertEquals("蜀道难 李白", card.cueText, "首句提示用标题加作者");
                TestSupport.assertEquals("＿＿＿，＿＿＿＿！", card.maskedAnswer, "整句挖空");
                TestSupport.assertEquals("噫吁嚱，危乎高哉！", card.answer, "答案全文");
                TestSupport.assertFalse(card.cueText.contains(card.answer), "提示不泄露答案");
                TestSupport.assertEquals("原句", card.answerLabel, "答案标签");
                TestSupport.assertTrue(card.cueLabel.length() > 0, "提示标签非空");

                LegacySchedule.Unit second = new LegacySchedule.Unit(
                    "chinese/bx1/u1/shu-dao-nan/s2", "chinese/bx1/u1/shu-dao-nan",
                    "sentence", "s2", 1, "蜀道之难，难于上青天。", "蜀道之难，难于上青天。",
                    "噫吁嚱，危乎高哉！", null);
                ReviewCard card2 = ReviewCard.forUnit(second);
                TestSupport.assertEquals("噫吁嚱，危乎高哉！", card2.cueText, "第二句提示用上一句原文");
                TestSupport.assertEquals("＿＿＿＿，＿＿＿＿＿。", card2.maskedAnswer, "第二句挖空");

                LegacySchedule.Unit noHint = new LegacySchedule.Unit(
                    "sentence-no-hint", "work", "sentence", "s1", 0,
                    "床前明月光", "床前明月光", null, null);
                ReviewCard card3 = ReviewCard.forUnit(noHint);
                TestSupport.assertEquals("", card3.cueText, "无提示时提示为空");
                TestSupport.assertFalse(card3.cueText.contains(card3.answer), "无提示不泄露答案");
            }
        });

        failures += TestSupport.run("注释/翻译/单词/短语单元的提示与挖空", new TestSupport.Case() {
            public void run() {
                LegacySchedule.Unit annotation = new LegacySchedule.Unit(
                    "chinese/bx1/u1/shu-dao-nan/s1.a1", "chinese/bx1/u1/shu-dao-nan",
                    "annotation", "s1.a1", 1, "噫吁嚱", "惊叹声。",
                    "噫吁嚱，危乎高哉！", "chinese/bx1/u1/shu-dao-nan/s1");
                ReviewCard annotationCard = ReviewCard.forUnit(annotation);
                TestSupport.assertEquals("注释提示", annotationCard.cueLabel, "注释提示标签");
                TestSupport.assertTrue(annotationCard.cueText.indexOf("噫吁嚱") >= 0, "注释提示包含词");
                TestSupport.assertTrue(annotationCard.cueText.indexOf("噫吁嚱，危乎高哉！") >= 0, "注释提示包含原句");
                TestSupport.assertEquals("＿＿＿。", annotationCard.maskedAnswer, "释义挖空保留句号");
                TestSupport.assertEquals("惊叹声。", annotationCard.answer, "注释答案");
                TestSupport.assertEquals("释义", annotationCard.answerLabel, "注释答案标签");
                TestSupport.assertFalse(annotationCard.cueText.indexOf("惊叹声") >= 0, "提示不泄露释义");

                LegacySchedule.Unit translation = new LegacySchedule.Unit(
                    "chinese/bx1/u1/shu-dao-nan/s1.t", "chinese/bx1/u1/shu-dao-nan",
                    "translation", "s1.t", 3, "噫吁嚱，危乎高哉！", "啊呀呀，多么高峻！",
                    "噫吁嚱，危乎高哉！", "chinese/bx1/u1/shu-dao-nan/s1");
                ReviewCard translationCard = ReviewCard.forUnit(translation);
                TestSupport.assertEquals("原句", translationCard.cueLabel, "翻译提示标签");
                TestSupport.assertEquals("噫吁嚱，危乎高哉！", translationCard.cueText, "翻译提示为原句");
                TestSupport.assertEquals("＿＿＿，＿＿＿＿！", translationCard.maskedAnswer, "译文挖空");
                TestSupport.assertEquals("白话译文", translationCard.answerLabel, "翻译答案标签");
                TestSupport.assertFalse(translationCard.cueText.indexOf("啊呀呀") >= 0, "提示不泄露译文");

                LegacySchedule.Unit word = new LegacySchedule.Unit(
                    "english/yybx1/u1/w001", "english/yybx1/u1/words",
                    "word", "w001", 6, "放弃；抛弃", "abandon",
                    "/əˈbændən/ v.", null);
                ReviewCard wordCard = ReviewCard.forUnit(word);
                TestSupport.assertEquals("单词", wordCard.cueLabel, "单词提示标签");
                TestSupport.assertTrue(wordCard.cueText.indexOf("放弃；抛弃") >= 0, "单词提示是中文释义");
                TestSupport.assertTrue(wordCard.cueText.indexOf("/əˈbændən/ v.") >= 0, "单词提示包含音标词性");
                TestSupport.assertEquals("_______", wordCard.maskedAnswer, "英文答案半角挖空");
                TestSupport.assertEquals("abandon", wordCard.answer, "单词答案是英文词条");
                TestSupport.assertEquals("单词", wordCard.answerLabel, "单词答案标签");
                TestSupport.assertFalse(wordCard.cueText.indexOf("abandon") >= 0, "提示不泄露英文词条");

                LegacySchedule.Unit phrase = new LegacySchedule.Unit(
                    "english/yybx1/u1/p001", "english/yybx1/u1/phrases",
                    "phrase", "p001", 8, "起飞；脱下", "take off", null, null);
                ReviewCard phraseCard = ReviewCard.forUnit(phrase);
                TestSupport.assertEquals("短语", phraseCard.cueLabel, "短语提示标签");
                TestSupport.assertEquals("起飞；脱下", phraseCard.cueText, "短语提示是中文释义");
                TestSupport.assertEquals("____ ___", phraseCard.maskedAnswer, "英文短语半角挖空保留空格");
                TestSupport.assertEquals("take off", phraseCard.answer, "短语答案是英文短语");
                TestSupport.assertEquals("短语", phraseCard.answerLabel, "短语答案标签");

                LegacySchedule.Unit unknown = new LegacySchedule.Unit(
                    "unknown", "work", "character-error", "x", 0,
                    "提示文字", "答案文字", null, null);
                ReviewCard unknownCard = ReviewCard.forUnit(unknown);
                TestSupport.assertEquals("提示文字", unknownCard.cueText, "未知类型回退到 prompt");
                TestSupport.assertEquals("＿＿＿＿", unknownCard.maskedAnswer, "未知类型仍挖空答案");
                TestSupport.assertEquals("答案文字", unknownCard.answer, "未知类型答案");
            }
        });
        return failures;
    }
}
