package com.studyapp.legacy;

import android.app.Activity;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.TextView;

import com.studyapp.legacy.core.LearningStateFile;
import com.studyapp.legacy.core.LegacyMainView;
import com.studyapp.legacy.core.LegacySchedule;
import com.studyapp.legacy.core.LegacyWork;

import java.util.List;

/**
 * 作品列表：每篇作品显示卡片预览与上次推进到哪，并给出进入推进的入口。
 * 主界面与逐篇推进页共用这一份；数据由调用方取一次传进来。
 */
final class WalkWorksView {
    /** 选了一篇作品。 */
    interface OnWorkSelected {
        void onWorkSelected(String workId);
    }

    private WalkWorksView() {}

    static void build(
            final Activity activity,
            LinearLayout container,
            List<LegacyWork> works,
            List<LegacySchedule.Unit> units,
            List<LearningStateFile.WalkPosition> positions,
            final OnWorkSelected listener) {
        if (works == null || works.isEmpty()) {
            TextView empty = new TextView(activity);
            empty.setText(LegacyMainView.noWorksState());
            empty.setTextSize(15);
            container.addView(empty);
            return;
        }

        List<LegacyMainView.WorkEntry> entries = LegacyMainView.works(works, units, positions);
        for (int i = 0; i < entries.size(); i++) {
            final LegacyMainView.WorkEntry entry = entries.get(i);

            TextView title = new TextView(activity);
            title.setText(entry.title);
            title.setTextSize(17);
            title.setPadding(0, LegacyUi.dp(activity, 14), 0, LegacyUi.dp(activity, 2));
            container.addView(title);

            TextView meta = new TextView(activity);
            meta.setText(entry.metaLine());
            meta.setTextSize(13);
            container.addView(meta);

            if (entry.preview.length() > 0) {
                TextView preview = new TextView(activity);
                preview.setText(entry.preview);
                preview.setTextSize(13);
                preview.setPadding(0, LegacyUi.dp(activity, 2), 0, LegacyUi.dp(activity, 2));
                container.addView(preview);
            }

            if (entry.positionLabel != null) {
                TextView position = new TextView(activity);
                position.setText("上次推进到：" + entry.positionLabel);
                position.setTextSize(13);
                position.setPadding(0, LegacyUi.dp(activity, 2), 0, LegacyUi.dp(activity, 2));
                container.addView(position);
            }

            TextView action = new TextView(activity);
            action.setText(entry.positionLabel == null ? "开始" : "继续");
            action.setTextSize(16);
            action.setPadding(0, LegacyUi.dp(activity, 6), 0, LegacyUi.dp(activity, 2));
            action.setOnClickListener(new View.OnClickListener() {
                public void onClick(View view) {
                    listener.onWorkSelected(entry.workId);
                }
            });
            container.addView(action);
        }
    }
}
