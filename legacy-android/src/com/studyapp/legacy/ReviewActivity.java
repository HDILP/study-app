package com.studyapp.legacy;

import android.app.Activity;
import android.os.Bundle;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

/** 复习界面占位；完整复习流程由后续工单实现。 */
public class ReviewActivity extends Activity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        LegacyDatabase db = new LegacyDatabase(this);

        ScrollView scroll = new ScrollView(this);
        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        int padding = (int) (16 * getResources().getDisplayMetrics().density + 0.5f);
        layout.setPadding(padding, padding, padding, padding);
        scroll.addView(layout);

        TextView heading = new TextView(this);
        heading.setText("复习");
        heading.setTextSize(22);
        layout.addView(heading);

        TextView body = new TextView(this);
        body.setTextSize(15);
        body.setPadding(0, padding / 2, 0, padding / 2);
        StringBuilder builder = new StringBuilder();
        builder.append("复习界面占位：完整复习流程将在后续版本实现。\n\n");
        if (db.getMetaValue("pack.id") == null) {
            builder.append("尚未导入内容包，无法开始复习。");
        } else {
            builder.append("内容包：").append(db.getMetaValue("pack.name"))
                .append("（版本 ").append(db.getMetaValue("pack.version")).append("）\n");
            builder.append("复习单元 ").append(db.countRows("units"))
                .append(" 个，复习记录 ").append(db.countRows("reviews")).append(" 条。\n\n");
            String preview = db.getFirstUnitPreview();
            if (preview != null) {
                builder.append(preview);
            }
        }
        body.setText(builder.toString());
        layout.addView(body);

        Button back = new Button(this);
        back.setText("返回");
        back.setAllCaps(false);
        back.setOnClickListener(new View.OnClickListener() {
            public void onClick(View view) {
                finish();
            }
        });
        layout.addView(back);

        setContentView(scroll);
    }
}
