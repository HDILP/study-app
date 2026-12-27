package com.studyapp.legacy;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import com.studyapp.legacy.core.ContentPack;
import com.studyapp.legacy.core.ISO8601;
import com.studyapp.legacy.core.LearningStateFile;
import com.studyapp.legacy.core.LegacyMainView;
import com.studyapp.legacy.core.LegacySchedule;
import com.studyapp.legacy.core.LegacyWork;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.TimeZone;

/**
 * legacy 端主界面：分三层——今天到期、逐篇推进、内容与数据。
 *
 * 主入口用按钮，低频操作用文字行，层级由布局自己表达。
 * 没有内容包时只留导入入口，其余不占位。
 */
public class MainActivity extends Activity {
    private static final int REQ_IMPORT_PACK = 1001;
    private static final int REQ_IMPORT_STATE = 1002;

    private LegacyDatabase db;
    private LinearLayout container;
    private String messageText = "";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        db = new LegacyDatabase(this);

        ScrollView scroll = new ScrollView(this);
        container = new LinearLayout(this);
        container.setOrientation(LinearLayout.VERTICAL);
        int padding = LegacyUi.dp(this, 16);
        container.setPadding(padding, padding, padding, padding);
        scroll.addView(container);
        setContentView(scroll);
    }

    @Override
    protected void onResume() {
        super.onResume();
        refresh();
    }

    /** 按「今天 / 逐篇推进 / 内容与数据」三层重排主界面。 */
    private void refresh() {
        container.removeAllViews();

        TextView heading = new TextView(this);
        heading.setText("复习");
        heading.setTextSize(22);
        container.addView(heading);

        boolean hasPack = db.getMetaValue("pack.id") != null;
        if (hasPack) {
            addText(nullToEmpty(db.getMetaValue("pack.name")) + " "
                + nullToEmpty(db.getMetaValue("pack.version")), 13);
            addText("作品 " + db.countRows("works") + " 个 · 复习单元 " + db.countRows("units") + " 个", 13);
        }

        int due = 0;
        List<LegacyWork> works = new ArrayList<LegacyWork>();
        List<LegacySchedule.Unit> units = new ArrayList<LegacySchedule.Unit>();
        List<LearningStateFile.WalkPosition> positions = new ArrayList<LearningStateFile.WalkPosition>();
        if (hasPack) {
            units = db.listReviewUnits();
            positions = db.listWalkPositions();
            works = db.listWorks();
            due = LegacyMainView.dueCount(units, db.listReviews(), System.currentTimeMillis());
        }
        List<LegacyMainView.Section> sections = LegacyMainView.layout(hasPack, due);
        for (int i = 0; i < sections.size(); i++) {
            LegacyMainView.Section section = sections.get(i);
            addSection(section.label);
            if (section.worksList) {
                renderWorks(works, units, positions);
                continue;
            }
            for (int j = 0; j < section.entries.size(); j++) {
                renderEntry(section.entries.get(j));
            }
        }

        if (messageText.length() > 0) {
            addText(messageText, 14);
        }
    }

    /** 逐篇推进这组的内容：作品列表，每篇显示上次推进到哪。 */
    private void renderWorks(
            List<LegacyWork> works,
            List<LegacySchedule.Unit> units,
            List<LearningStateFile.WalkPosition> positions) {
        WalkWorksView.build(this, container, works, units, positions, new WalkWorksView.OnWorkSelected() {
            public void onWorkSelected(String workId) {
                startActivity(WalkActivity.intent(MainActivity.this, workId));
            }
        });
    }

    /** 按角色渲染一项：主入口是按钮，低频操作是文字行，实情是普通文字。 */
    private void renderEntry(LegacyMainView.Entry entry) {
        if (entry.kind == LegacyMainView.EntryKind.TEXT) {
            addText(entry.text, 15);
            return;
        }
        if (entry.kind == LegacyMainView.EntryKind.PRIMARY) {
            addPrimaryButton(entry.text, entry.action);
            return;
        }
        addSecondaryAction(entry.text, entry.action);
    }

    private void addPrimaryButton(String label, final LegacyMainView.Action action) {
        Button button = new Button(this);
        button.setText(label);
        button.setAllCaps(false);
        button.setOnClickListener(new View.OnClickListener() {
            public void onClick(View view) {
                runAction(action);
            }
        });
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        params.topMargin = LegacyUi.dp(this, 8);
        container.addView(button, params);
    }

    /** 低频操作：文字行，不用按钮抢主入口的视线。 */
    private void addSecondaryAction(String label, final LegacyMainView.Action action) {
        TextView view = new TextView(this);
        view.setText(label);
        view.setTextSize(16);
        view.setPadding(0, LegacyUi.dp(this, 14), 0, LegacyUi.dp(this, 2));
        view.setOnClickListener(new View.OnClickListener() {
            public void onClick(View view) {
                runAction(action);
            }
        });
        container.addView(view);
    }

    private void runAction(LegacyMainView.Action action) {
        if (action == null) {
            return;
        }
        switch (action) {
            case REVIEW:
                startActivity(new Intent(this, ReviewActivity.class));
                break;
            case IMPORT_PACK:
                pickFile(REQ_IMPORT_PACK);
                break;
            case IMPORT_STATE:
                pickFile(REQ_IMPORT_STATE);
                break;
            case EXPORT_STATE:
                exportState();
                break;
            case EXPORT_PACK:
                exportPack();
                break;
            default:
                break;
        }
    }

    private void addSection(String label) {
        TextView section = new TextView(this);
        section.setText(label);
        section.setTextSize(13);
        section.setPadding(0, LegacyUi.dp(this, 20), 0, LegacyUi.dp(this, 4));
        container.addView(section);
    }

    private void addText(String text, int size) {
        TextView view = new TextView(this);
        view.setText(text);
        view.setTextSize(size);
        view.setPadding(0, LegacyUi.dp(this, 2), 0, LegacyUi.dp(this, 2));
        container.addView(view);
    }

    private void pickFile(int requestCode) {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("*/*");
        try {
            startActivityForResult(intent, requestCode);
        } catch (ActivityNotFoundException openDocumentMissing) {
            Intent fallback = new Intent(Intent.ACTION_GET_CONTENT);
            fallback.addCategory(Intent.CATEGORY_OPENABLE);
            fallback.setType("*/*");
            try {
                startActivityForResult(fallback, requestCode);
            } catch (ActivityNotFoundException fallbackMissing) {
                messageText = "打开文件选择器失败：当前设备没有可用的文件选择器。";
                refresh();
            }
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (resultCode != RESULT_OK || data == null || data.getData() == null) {
            return;
        }
        final Uri uri = data.getData();
        final int kind = requestCode;
        runAsync(new Runnable() {
            public void run() {
                try {
                    String text = readUri(uri);
                    if (kind == REQ_IMPORT_PACK) {
                        final ContentPack pack = ContentPack.parse(stripBom(text));
                        db.replacePack(pack);
                        final String message = "已导入内容包：" + pack.name + "（版本 " + pack.version + "）\n"
                            + "作品 " + db.countRows("works") + " 个，复习单元 " + db.countRows("units") + " 个。";
                        runOnUiThread(new Runnable() {
                            public void run() {
                                messageText = message;
                                refresh();
                            }
                        });
                    } else {
                        final LearningStateFile file = LearningStateFile.parse(stripBom(text));
                        db.importState(file);
                        int errors = file.characterErrors == null ? 0 : file.characterErrors.size();
                        int positions = file.walkPositions == null ? 0 : file.walkPositions.size();
                        final String message = "已导入学习状态：复习记录 " + file.reviews.size()
                            + " 条，错字 " + errors + " 条"
                            + (positions > 0 ? "，推进位置 " + positions + " 条" : "")
                            + (file.settings != null ? "，含学习者设置。" : "。");
                        runOnUiThread(new Runnable() {
                            public void run() {
                                messageText = message;
                                refresh();
                            }
                        });
                    }
                } catch (final Exception error) {
                    final String prefix = kind == REQ_IMPORT_PACK ? "导入内容包失败：" : "导入学习状态失败：";
                    runOnUiThread(new Runnable() {
                        public void run() {
                            messageText = prefix + messageOf(error);
                            refresh();
                        }
                    });
                }
            }
        });
    }

    private void exportState() {
        if (db.getMetaValue("pack.id") == null) {
            messageText = "导出学习状态失败：请先导入内容包，再导出学习状态。";
            refresh();
            return;
        }
        runAsync(new Runnable() {
            public void run() {
                try {
                    LearningStateFile.StudyState state = new LearningStateFile.StudyState();
                    state.reviews = db.listReviews();
                    List<LearningStateFile.CharacterError> errors = db.listCharacterErrors();
                    if (!errors.isEmpty()) {
                        state.characterErrors = errors;
                    }
                    List<LearningStateFile.WalkPosition> positions = db.listWalkPositions();
                    if (!positions.isEmpty()) {
                        state.walkPositions = positions;
                    }
                    String exportedAt = ISO8601.formatNow();
                    String text = LearningStateFile.serialize(
                        state,
                        db.getMetaValue("pack.id"),
                        db.getMetaValue("pack.version"),
                        exportedAt,
                        db.getSettings());
                    final File file = new File(exportDir(), "study-app-learning-state-" + compactTimestamp() + ".json");
                    writeText(file, text);
                    final int reviewCount = state.reviews.size();
                    final int errorCount = errors.size();
                    final int positionCount = positions.size();
                    runOnUiThread(new Runnable() {
                        public void run() {
                            messageText = "已导出学习状态到：\n" + file.getAbsolutePath()
                                + "\n复习记录 " + reviewCount + " 条，错字 " + errorCount + " 条，推进位置 "
                                + positionCount + " 条。";
                            refresh();
                            shareFile(file, "application/json", "分享学习状态文件");
                        }
                    });
                } catch (final Exception error) {
                    runOnUiThread(new Runnable() {
                        public void run() {
                            messageText = "导出学习状态失败：" + messageOf(error);
                            refresh();
                        }
                    });
                }
            }
        });
    }

    private void exportPack() {
        final String stored = db.getPackJson();
        if (stored == null) {
            messageText = "导出内容包失败：尚未导入内容包。";
            refresh();
            return;
        }
        runAsync(new Runnable() {
            public void run() {
                try {
                    ContentPack pack = ContentPack.parse(stored);
                    String text = ContentPack.serialize(pack);
                    String filename = "study-app-pack-" + sanitize(pack.id) + "-" + sanitize(pack.version) + ".json";
                    final File file = new File(exportDir(), filename);
                    writeText(file, text);
                    runOnUiThread(new Runnable() {
                        public void run() {
                            messageText = "已导出内容包到：\n" + file.getAbsolutePath();
                            refresh();
                            shareFile(file, "application/json", "分享内容包文件");
                        }
                    });
                } catch (final Exception error) {
                    runOnUiThread(new Runnable() {
                        public void run() {
                            messageText = "导出内容包失败：" + messageOf(error);
                            refresh();
                        }
                    });
                }
            }
        });
    }

    private void shareFile(File file, String mimeType, String chooserTitle) {
        try {
            Intent send = new Intent(Intent.ACTION_SEND);
            send.setType(mimeType);
            send.putExtra(Intent.EXTRA_STREAM, Uri.fromFile(file));
            send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            startActivity(Intent.createChooser(send, chooserTitle));
        } catch (Exception error) {
            messageText = messageText + "\n（无法打开分享面板，请按上面的路径取文件）";
            refresh();
        }
    }

    private File exportDir() {
        File base = getExternalFilesDir(null);
        if (base == null) {
            base = getFilesDir();
        }
        File dir = new File(base, "exports");
        if (!dir.exists()) {
            dir.mkdirs();
        }
        return dir;
    }

    private String readUri(Uri uri) throws IOException {
        InputStream input = getContentResolver().openInputStream(uri);
        if (input == null) {
            throw new IOException("无法读取所选文件");
        }
        try {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buffer = new byte[8192];
            int read;
            while ((read = input.read(buffer)) != -1) {
                out.write(buffer, 0, read);
            }
            return new String(out.toByteArray(), "UTF-8");
        } finally {
            input.close();
        }
    }

    private String stripBom(String text) {
        if (text != null && text.length() > 0 && text.charAt(0) == 0xFEFF) {
            return text.substring(1);
        }
        return text;
    }

    private void writeText(File file, String text) throws IOException {
        FileOutputStream out = new FileOutputStream(file);
        try {
            out.write(text.getBytes("UTF-8"));
        } finally {
            out.close();
        }
    }

    private String compactTimestamp() {
        SimpleDateFormat format = new SimpleDateFormat("yyyyMMdd-HHmmss", Locale.US);
        format.setTimeZone(TimeZone.getTimeZone("UTC"));
        return format.format(new Date());
    }

    private String sanitize(String value) {
        return value == null ? "unknown" : value.replaceAll("[^a-zA-Z0-9._-]", "_");
    }

    private String nullToEmpty(String value) {
        return value == null ? "" : value;
    }

    private String messageOf(Throwable error) {
        return error.getMessage() == null ? error.toString() : error.getMessage();
    }

    private void runAsync(final Runnable task) {
        Thread thread = new Thread(new Runnable() {
            public void run() {
                task.run();
            }
        });
        thread.start();
    }
}
