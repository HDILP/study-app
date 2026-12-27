package com.studyapp.legacy;

import android.app.Activity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import com.studyapp.legacy.core.LearningStateFile;
import com.studyapp.legacy.core.LegacyMainView;
import com.studyapp.legacy.core.LegacySchedule;
import com.studyapp.legacy.core.LegacyWork;

import java.util.List;

/**
 * 作品列表：每篇作品显示上次推进到哪，并给出进入推进的按钮。
 * 主界面与逐篇推进页共用这一份。
 */
final class WalkWorksView {
    /** 选了一篇作品。 */
    interface OnWorkSelected {
        void onWorkSelected(String workId);
    }

    private WalkWorksView() {}

    static void build(
            final Activity activity,
            LegacyDatabase db,
            LinearLayout container,
            final OnWorkSelected listener) {
        List<LegacyWork> works = db.listWorks();
        List<LegacySchedule.Unit> units = db.listReviewUnits();
        List<LearningStateFile.WalkPosition> positions = db.listWalkPositions();
        List<LegacyMainView.WorkEntry> entries = LegacyMainView.works(works, units, positions);

        for (int i = 0; i < entries.size(); i++) {
            final LegacyMainView.WorkEntry entry = entries.get(i);

            TextView title = new TextView(activity);
            title.setText(entry.title);
            title.setTextSize(18);
            title.setPadding(0, LegacyUi.dp(activity, 12), 0, LegacyUi.dp(activity, 2));
            container.addView(title);

            TextView meta = new TextView(activity);
            meta.setText(entry.author + "　" + entry.bookName + " / " + entry.unitName);
            meta.setTextSize(13);
            container.addView(meta);

            if (entry.positionLabel != null) {
                TextView position = new TextView(activity);
                position.setText("上次推进到：" + entry.positionLabel);
                position.setTextSize(13);
                position.setPadding(0, LegacyUi.dp(activity, 2), 0, LegacyUi.dp(activity, 4));
                container.addView(position);
            }

            Button button = new Button(activity);
            button.setText(entry.positionLabel == null ? "开始" : "继续");
            button.setAllCaps(false);
            button.setOnClickListener(new View.OnClickListener() {
                public void onClick(View view) {
                    listener.onWorkSelected(entry.workId);
                }
            });
            container.addView(button);
        }
    }
}
