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
import com.studyapp.legacy.core.ReviewCard;

import java.util.List;

/**
 * 复习界面：按固定规则（记得 +4 天、不记得 +1 天）选出今日到期队列，
 * 逐条呈现提示与挖空自评；点击评分后立刻显示答案并把带真实时间的复习记录写入 SQLite。
 */
public class ReviewActivity extends Activity {
    private LegacyDatabase db;
    private List<LegacySchedule.DueUnit> queue;
    private int index;
    private int completed;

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
        buildViews();
        loadQueue();
    }

    @Override
    protected void onDestroy() {
        if (db != null) {
            db.close();
        }
        super.onDestroy();
    }

    private void buildViews() {
        ScrollView scroll = new ScrollView(this);
        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        int padding = dp(16);
        layout.setPadding(padding, padding, padding, padding);
        scroll.addView(layout);

        TextView heading = new TextView(this);
        heading.setText("复习");
        heading.setTextSize(22);
        layout.addView(heading);

        progressView = new TextView(this);
        progressView.setTextSize(14);
        progressView.setPadding(0, dp(6), 0, dp(4));
        layout.addView(progressView);

        statusView = new TextView(this);
        statusView.setTextSize(15);
        statusView.setPadding(0, dp(4), 0, dp(8));
        layout.addView(statusView);

        cueLabelView = new TextView(this);
        cueLabelView.setTextSize(13);
        layout.addView(cueLabelView);

        cueTextView = new TextView(this);
        cueTextView.setTextSize(17);
        cueTextView.setPadding(0, dp(4), 0, dp(12));
        layout.addView(cueTextView);

        answerLabelView = new TextView(this);
        answerLabelView.setTextSize(13);
        layout.addView(answerLabelView);

        answerView = new TextView(this);
        answerView.setTextSize(20);
        answerView.setPadding(0, dp(4), 0, dp(12));
        layout.addView(answerView);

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
        layout.addView(ratingRow);

        nextButton = new Button(this);
        nextButton.setText("下一题");
        nextButton.setAllCaps(false);
        nextButton.setOnClickListener(new View.OnClickListener() {
            public void onClick(View view) {
                showNext();
            }
        });
        LinearLayout.LayoutParams nextParams = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        nextParams.topMargin = dp(8);
        layout.addView(nextButton, nextParams);

        Button backButton = new Button(this);
        backButton.setText("返回");
        backButton.setAllCaps(false);
        backButton.setOnClickListener(new View.OnClickListener() {
            public void onClick(View view) {
                finish();
            }
        });
        LinearLayout.LayoutParams backParams = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        backParams.topMargin = dp(12);
        layout.addView(backButton, backParams);

        setContentView(scroll);
    }

    private void loadQueue() {
        String packId = db.getMetaValue("pack.id");
        if (packId == null) {
            showEmpty("尚未导入内容包，无法开始复习。",
                "请返回主界面，点击「导入内容包」先导入 study-app/pack@1 JSON 文件。");
            return;
        }
        List<LegacySchedule.Unit> units = db.listReviewUnits();
        if (units.isEmpty()) {
            showEmpty("内容包中没有可复习的单元。", "请返回主界面检查内容包或重新导入。");
            return;
        }
        List<LearningStateFile.Review> reviews = db.listReviews();
        queue = LegacySchedule.selectDue(units, reviews, System.currentTimeMillis());
        if (queue.isEmpty()) {
            showEmpty("今天没有到期的复习单元。",
                "所有到期的复习单元都已完成。可以返回主界面，点击「导出学习状态」把记录合并回主设备。");
            return;
        }
        index = 0;
        completed = 0;
        showCurrent();
    }

    private void showEmpty(String title, String detail) {
        progressView.setText("");
        statusView.setText(title);
        cueLabelView.setVisibility(View.GONE);
        cueTextView.setVisibility(View.VISIBLE);
        cueTextView.setText(detail);
        answerLabelView.setVisibility(View.GONE);
        answerView.setVisibility(View.GONE);
        ratingRow.setVisibility(View.GONE);
        nextButton.setVisibility(View.GONE);
    }

    private void showCurrent() {
        LegacySchedule.DueUnit due = queue.get(index);
        ReviewCard card = ReviewCard.forUnit(due.unit);
        progressView.setText("第 " + (index + 1) + " / " + queue.size() + " 题");
        statusView.setText("看提示在脑中回忆，再选择「记得」或「不记得」。");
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
    }

    private void rate(String rating) {
        if (queue == null || index < 0 || index >= queue.size()) {
            return;
        }
        LegacySchedule.DueUnit due = queue.get(index);
        ReviewCard card = ReviewCard.forUnit(due.unit);
        String reviewedAt = ISO8601.toIso(System.currentTimeMillis());
        try {
            db.recordReview(due.unit.unitId, reviewedAt, rating);
        } catch (RuntimeException error) {
            statusView.setText("写入复习记录失败：" + messageOf(error) + "\n请重试。");
            return;
        }
        completed++;
        ratingRow.setVisibility(View.GONE);
        statusView.setText("已记录：" + (LegacySchedule.RATING_REMEMBER.equals(rating) ? "记得" : "不记得"));
        answerLabelView.setVisibility(View.VISIBLE);
        answerLabelView.setText(card.answerLabel);
        answerView.setVisibility(View.VISIBLE);
        answerView.setText(card.answer);
        nextButton.setVisibility(View.VISIBLE);
        nextButton.setText(index + 1 >= queue.size() ? "查看今日完成" : "下一题");
    }

    private void showNext() {
        index++;
        if (queue == null || index >= queue.size()) {
            showCompletion();
            return;
        }
        showCurrent();
    }

    private void showCompletion() {
        progressView.setText("");
        statusView.setText("今日复习完成！");
        cueLabelView.setVisibility(View.GONE);
        cueTextView.setVisibility(View.VISIBLE);
        cueTextView.setText("本次共复习 " + completed + " 个单元。\n"
            + "请返回主界面，点击「导出学习状态」把复习记录合并回主设备。");
        answerLabelView.setVisibility(View.GONE);
        answerView.setVisibility(View.GONE);
        ratingRow.setVisibility(View.GONE);
        nextButton.setVisibility(View.GONE);
    }

    private String messageOf(Throwable error) {
        return error.getMessage() == null ? error.toString() : error.getMessage();
    }

    private int dp(int value) {
        return (int) (value * getResources().getDisplayMetrics().density + 0.5f);
    }
}
