package com.studyapp.legacy;

import android.app.Activity;
import android.os.Bundle;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import com.studyapp.legacy.core.ISO8601;
import com.studyapp.legacy.core.LearningStateFile;
import com.studyapp.legacy.core.LegacySchedule;
import com.studyapp.legacy.core.LegacyWalk;
import com.studyapp.legacy.core.ReviewCard;

import java.util.List;

/**
 * 逐篇推进：先选作品，再按顺序推进复习单元。
 *
 * 每次展示新单元时把推进位置写进现有 meta 键值表（不改 schema、不升数据库版本）；
 * 退出后再次进入从上次停留的单元原地继续，单元消失时按回退规则处理。
 * 评分只写「记得」与「不记得」，不产生「答错」与错字。
 */
public class WalkActivity extends Activity {
    private LegacyDatabase db;
    private LinearLayout container;

    private LegacyWalk.Session session;
    private String workId;

    private TextView progressView;
    private TextView statusView;
    private TextView cueLabelView;
    private TextView cueTextView;
    private TextView answerLabelView;
    private TextView answerView;
    private LinearLayout ratingRow;
    private Button rememberButton;
    private Button forgotButton;
    private Button nextButton;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        db = new LegacyDatabase(this);

        ScrollView scroll = new ScrollView(this);
        container = new LinearLayout(this);
        container.setOrientation(LinearLayout.VERTICAL);
        int padding = dp(16);
        container.setPadding(padding, padding, padding, padding);
        scroll.addView(container);
        setContentView(scroll);

        showWorks();
    }

    @Override
    protected void onDestroy() {
        if (db != null) {
            db.close();
        }
        super.onDestroy();
    }

    /** 作品列表：每篇作品显示上次推进到哪。 */
    private void showWorks() {
        container.removeAllViews();
        session = null;
        workId = null;

        TextView heading = new TextView(this);
        heading.setText("逐篇推进");
        heading.setTextSize(22);
        container.addView(heading);

        if (db.getMetaValue("pack.id") == null) {
            addNote("尚未导入内容包。");
            addButton("返回", new Runnable() {
                public void run() {
                    finish();
                }
            });
            return;
        }

        List<LegacyDatabase.WorkRow> works = db.listWorks();
        if (works.isEmpty()) {
            addNote("内容包中没有作品。");
            addButton("返回", new Runnable() {
                public void run() {
                    finish();
                }
            });
            return;
        }

        List<LearningStateFile.WalkPosition> positions = db.listWalkPositions();
        for (int i = 0; i < works.size(); i++) {
            LegacyDatabase.WorkRow work = works.get(i);

            TextView title = new TextView(this);
            title.setText(work.title);
            title.setTextSize(18);
            title.setPadding(0, dp(12), 0, dp(2));
            container.addView(title);

            TextView meta = new TextView(this);
            meta.setText(work.author + "　" + work.bookName + " / " + work.unitName);
            meta.setTextSize(13);
            container.addView(meta);

            final String label = positionLabel(work, positions);
            if (label != null) {
                TextView position = new TextView(this);
                position.setText("上次推进到：" + label);
                position.setTextSize(13);
                position.setPadding(0, dp(2), 0, dp(4));
                container.addView(position);
            }

            final String targetWorkId = work.workId;
            addButton(label == null ? "开始" : "继续", new Runnable() {
                public void run() {
                    startWalk(targetWorkId);
                }
            });
        }

        addButton("返回", new Runnable() {
            public void run() {
                finish();
            }
        });
    }

    /** 进入某篇作品的推进：从上次停留的单元开始。 */
    private void startWalk(String targetWorkId) {
        container.removeAllViews();
        workId = targetWorkId;

        List<LegacySchedule.Unit> units = db.listUnitsForWork(workId);
        List<LearningStateFile.Review> reviews = db.listReviews();
        session = LegacyWalk.Session.start(units, reviews, positionsOfWork(workId));
        if (session.size() == 0) {
            addNote("这篇作品还没有复习单元。");
            addButton("返回作品列表", new Runnable() {
                public void run() {
                    showWorks();
                }
            });
            return;
        }

        buildWalkViews();
        showCurrent();
    }

    private void buildWalkViews() {
        TextView heading = new TextView(this);
        heading.setText("逐篇推进");
        heading.setTextSize(22);
        container.addView(heading);

        progressView = new TextView(this);
        progressView.setTextSize(14);
        progressView.setPadding(0, dp(6), 0, dp(4));
        container.addView(progressView);

        statusView = new TextView(this);
        statusView.setTextSize(15);
        statusView.setPadding(0, dp(4), 0, dp(8));
        container.addView(statusView);

        cueLabelView = new TextView(this);
        cueLabelView.setTextSize(13);
        container.addView(cueLabelView);

        cueTextView = new TextView(this);
        cueTextView.setTextSize(17);
        cueTextView.setPadding(0, dp(4), 0, dp(12));
        container.addView(cueTextView);

        answerLabelView = new TextView(this);
        answerLabelView.setTextSize(13);
        container.addView(answerLabelView);

        answerView = new TextView(this);
        answerView.setTextSize(20);
        answerView.setPadding(0, dp(4), 0, dp(12));
        container.addView(answerView);

        ratingRow = new LinearLayout(this);
        ratingRow.setOrientation(LinearLayout.HORIZONTAL);
        rememberButton = new Button(this);
        rememberButton.setText("记得");
        rememberButton.setAllCaps(false);
        rememberButton.setOnClickListener(new View.OnClickListener() {
            public void onClick(View view) {
                rate(LegacySchedule.RATING_REMEMBER);
            }
        });
        forgotButton = new Button(this);
        forgotButton.setText("不记得");
        forgotButton.setAllCaps(false);
        forgotButton.setOnClickListener(new View.OnClickListener() {
            public void onClick(View view) {
                rate(LegacySchedule.RATING_FORGOT);
            }
        });
        ratingRow.addView(rememberButton, new LinearLayout.LayoutParams(
            0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
        ratingRow.addView(forgotButton, new LinearLayout.LayoutParams(
            0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
        container.addView(ratingRow);

        nextButton = new Button(this);
        nextButton.setText("下一个");
        nextButton.setAllCaps(false);
        nextButton.setOnClickListener(new View.OnClickListener() {
            public void onClick(View view) {
                goNext();
            }
        });
        LinearLayout.LayoutParams nextParams = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        nextParams.topMargin = dp(8);
        container.addView(nextButton, nextParams);

        addButton("返回作品列表", new Runnable() {
            public void run() {
                showWorks();
            }
        });
    }

    /** 展示当前单元，并把位置写进 meta 键值表。 */
    private void showCurrent() {
        LegacyWalk.Step step = session.current();
        if (step == null) {
            showWorks();
            return;
        }
        ReviewCard card = ReviewCard.forUnit(step.unit, step.translationCue);
        progressView.setText("第 " + (session.index() + 1) + " / " + session.size() + " 个");
        cueLabelView.setVisibility(View.VISIBLE);
        cueLabelView.setText(card.cueLabel);
        cueTextView.setVisibility(View.VISIBLE);
        cueTextView.setText(card.cueText.length() == 0 ? "（无额外提示）" : card.cueText);
        answerLabelView.setVisibility(View.VISIBLE);
        answerLabelView.setText("回忆后自评");
        answerView.setVisibility(View.VISIBLE);
        answerView.setText(card.maskedAnswer);
        ratingRow.setVisibility(View.VISIBLE);
        rememberButton.setEnabled(true);
        forgotButton.setEnabled(true);
        nextButton.setVisibility(View.GONE);
        savePosition(step);
    }

    /** 评分：写复习记录并显示答案；位置不动。 */
    private void rate(String rating) {
        if (session == null) {
            return;
        }
        LegacyWalk.Step step = session.current();
        if (step == null) {
            return;
        }
        ReviewCard card = ReviewCard.forUnit(step.unit, step.translationCue);
        String reviewedAt = ISO8601.toIso(System.currentTimeMillis());
        try {
            db.recordReview(step.unit.unitId, reviewedAt, rating);
        } catch (RuntimeException error) {
            statusView.setText("写入复习记录失败：" + messageOf(error));
            return;
        }
        statusView.setText("已记录：" + (LegacySchedule.RATING_REMEMBER.equals(rating) ? "记得" : "不记得"));
        ratingRow.setVisibility(View.GONE);
        answerLabelView.setVisibility(View.VISIBLE);
        answerLabelView.setText(card.answerLabel);
        answerView.setVisibility(View.VISIBLE);
        answerView.setText(card.answer);
        nextButton.setVisibility(View.VISIBLE);
        nextButton.setText(session.hasNext() ? "下一个" : "完成本篇");
    }

    /** 翻到下一个单元：位置随之推进。 */
    private void goNext() {
        if (session == null) {
            showWorks();
            return;
        }
        LegacyWalk.Step step = session.next();
        if (step == null) {
            showWorks();
            return;
        }
        statusView.setText("");
        showCurrent();
    }

    /** 位置记「当前展示的复习单元」：展示即写入，评分不改变位置。 */
    private void savePosition(LegacyWalk.Step step) {
        try {
            db.saveWalkPosition(workId, step.unit.unitId, ISO8601.toIso(System.currentTimeMillis()));
        } catch (RuntimeException error) {
            statusView.setText("写入推进位置失败：" + messageOf(error));
        }
    }

    /** 作品列表里「上次推进到」的一句话说明；没有可用位置时返回 null。 */
    private String positionLabel(LegacyDatabase.WorkRow work, List<LearningStateFile.WalkPosition> positions) {
        LearningStateFile.WalkPosition position = positionOf(work.workId, positions);
        if (position == null) {
            return null;
        }
        return LegacyWalk.positionLabel(db.listUnitsForWork(work.workId), position);
    }

    /** 该作品最新的位置。 */
    private LearningStateFile.WalkPosition positionOf(String targetWorkId, List<LearningStateFile.WalkPosition> positions) {
        LearningStateFile.WalkPosition latest = null;
        for (int i = 0; i < positions.size(); i++) {
            LearningStateFile.WalkPosition position = positions.get(i);
            if (position == null || position.workId == null || !targetWorkId.equals(position.workId)) {
                continue;
            }
            if (latest == null || compareTime(position.updatedAt, latest.updatedAt) > 0) {
                latest = position;
            }
        }
        return latest;
    }

    /** 该作品的全部位置。 */
    private List<LearningStateFile.WalkPosition> positionsOfWork(String targetWorkId) {
        List<LearningStateFile.WalkPosition> positions = db.listWalkPositions();
        List<LearningStateFile.WalkPosition> result = new java.util.ArrayList<LearningStateFile.WalkPosition>();
        for (int i = 0; i < positions.size(); i++) {
            LearningStateFile.WalkPosition position = positions.get(i);
            if (position != null && targetWorkId.equals(position.workId)) {
                result.add(position);
            }
        }
        return result;
    }

    /** 比较两个 UTC ISO 8601 时间戳；解析不了当作更旧。 */
    private int compareTime(String left, String right) {
        try {
            long leftMillis = ISO8601.parseTimestamp(left, "updatedAt");
            long rightMillis = ISO8601.parseTimestamp(right, "updatedAt");
            if (leftMillis == rightMillis) {
                return 0;
            }
            return leftMillis < rightMillis ? -1 : 1;
        } catch (RuntimeException error) {
            return 0;
        }
    }

    private void addNote(String text) {
        TextView note = new TextView(this);
        note.setText(text);
        note.setTextSize(15);
        note.setPadding(0, dp(8), 0, dp(8));
        container.addView(note);
    }

    private void addButton(String label, final Runnable action) {
        Button button = new Button(this);
        button.setText(label);
        button.setAllCaps(false);
        button.setOnClickListener(new View.OnClickListener() {
            public void onClick(View view) {
                action.run();
            }
        });
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        params.topMargin = dp(8);
        container.addView(button, params);
    }

    private String messageOf(Throwable error) {
        return error.getMessage() == null ? error.toString() : error.getMessage();
    }

    private int dp(int value) {
        return (int) (value * getResources().getDisplayMetrics().density + 0.5f);
    }
}
