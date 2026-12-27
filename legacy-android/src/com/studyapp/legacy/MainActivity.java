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

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.TimeZone;

/** legacy 端主界面：导入/导出内容包与学习状态、查看统计、进入复习。 */
public class MainActivity extends Activity {
    private static final int REQ_IMPORT_PACK = 1001;
    private static final int REQ_IMPORT_STATE = 1002;

    private LegacyDatabase db;
    private TextView summaryView;
    private TextView worksView;
    private TextView messageView;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        db = new LegacyDatabase(this);

        ScrollView scroll = new ScrollView(this);
        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        int padding = dp(16);
        layout.setPadding(padding, padding, padding, padding);
        scroll.addView(layout);

        TextView heading = new TextView(this);
        heading.setText("复习应用（Android 4.4 旧版）");
        heading.setTextSize(22);
        layout.addView(heading);

        TextView description = new TextView(this);
        description.setText("导入主设备导出的内容包与学习状态，在本机复习后再导出学习状态合并回主设备。");
        description.setTextSize(14);
        description.setPadding(0, dp(6), 0, dp(10));
        layout.addView(description);

        summaryView = new TextView(this);
        summaryView.setTextSize(15);
        layout.addView(summaryView);

        worksView = new TextView(this);
        worksView.setTextSize(14);
        worksView.setPadding(0, dp(8), 0, dp(8));
        layout.addView(worksView);

        addButton(layout, "导入内容包", new View.OnClickListener() {
            public void onClick(View view) {
                pickFile(REQ_IMPORT_PACK);
            }
        });
        addButton(layout, "导入学习状态", new View.OnClickListener() {
            public void onClick(View view) {
                pickFile(REQ_IMPORT_STATE);
            }
        });
        addButton(layout, "开始复习", new View.OnClickListener() {
            public void onClick(View view) {
                startActivity(new Intent(MainActivity.this, ReviewActivity.class));
            }
        });
        addButton(layout, "逐篇推进", new View.OnClickListener() {
            public void onClick(View view) {
                startActivity(new Intent(MainActivity.this, WalkActivity.class));
            }
        });
        addButton(layout, "导出学习状态", new View.OnClickListener() {
            public void onClick(View view) {
                exportState();
            }
        });
        addButton(layout, "导出内容包", new View.OnClickListener() {
            public void onClick(View view) {
                exportPack();
            }
        });

        messageView = new TextView(this);
        messageView.setTextSize(14);
        messageView.setPadding(0, dp(12), 0, 0);
        layout.addView(messageView);

        setContentView(scroll);
        refreshSummary();
    }

    @Override
    protected void onResume() {
        super.onResume();
        refreshSummary();
    }

    private void addButton(LinearLayout parent, String label, View.OnClickListener listener) {
        Button button = new Button(this);
        button.setText(label);
        button.setAllCaps(false);
        button.setOnClickListener(listener);
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        params.topMargin = dp(8);
        parent.addView(button, params);
    }

    private int dp(int value) {
        return (int) (value * getResources().getDisplayMetrics().density + 0.5f);
    }

    private void refreshSummary() {
        String packId = db.getMetaValue("pack.id");
        StringBuilder builder = new StringBuilder();
        if (packId == null) {
            builder.append("尚未导入内容包。\n请点击「导入内容包」选择 study-app/pack@1 JSON 文件。");
            worksView.setText("");
        } else {
            builder.append("内容包：").append(nullToEmpty(db.getMetaValue("pack.name"))).append("\n");
            builder.append("版本：").append(nullToEmpty(db.getMetaValue("pack.version"))).append("\n");
            builder.append("许可：").append(nullToEmpty(db.getMetaValue("pack.license"))).append("\n");
            builder.append("内容包 ID：").append(packId).append("\n");
            builder.append("作品数量：").append(db.countRows("works")).append("\n");
            builder.append("复习单元数量：").append(db.countRows("units")).append("\n");
            builder.append("复习记录数量：").append(db.countRows("reviews")).append("\n");
            builder.append("错字记录数量：").append(db.countRows("character_errors")).append("\n");
            String worksText = db.getWorksSummaryText();
            worksView.setText(worksText.length() == 0 ? "（内容包暂无作品）" : "作品列表：\n" + worksText);
        }
        builder.append("\n导出目录：\n").append(exportDir().getAbsolutePath());
        summaryView.setText(builder.toString());
    }

    private String nullToEmpty(String value) {
        return value == null ? "" : value;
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
                messageView.setText("打开文件选择器失败：当前设备没有可用的文件选择器。");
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
                                refreshSummary();
                                messageView.setText(message);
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
                                refreshSummary();
                                messageView.setText(message);
                            }
                        });
                    }
                } catch (final Exception error) {
                    final String prefix = kind == REQ_IMPORT_PACK ? "导入内容包失败：" : "导入学习状态失败：";
                    runOnUiThread(new Runnable() {
                        public void run() {
                            messageView.setText(prefix + messageOf(error));
                        }
                    });
                }
            }
        });
    }

    private void exportState() {
        if (db.getMetaValue("pack.id") == null) {
            messageView.setText("导出学习状态失败：请先导入内容包，再导出学习状态。");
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
                            refreshSummary();
                            messageView.setText("已导出学习状态到：\n" + file.getAbsolutePath()
                                + "\n复习记录 " + reviewCount + " 条，错字 " + errorCount + " 条，推进位置 "
                                + positionCount + " 条。");
                            shareFile(file, "application/json", "分享学习状态文件");
                        }
                    });
                } catch (final Exception error) {
                    runOnUiThread(new Runnable() {
                        public void run() {
                            messageView.setText("导出学习状态失败：" + messageOf(error));
                        }
                    });
                }
            }
        });
    }

    private void exportPack() {
        final String stored = db.getPackJson();
        if (stored == null) {
            messageView.setText("导出内容包失败：尚未导入内容包。");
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
                            refreshSummary();
                            messageView.setText("已导出内容包到：\n" + file.getAbsolutePath());
                            shareFile(file, "application/json", "分享内容包文件");
                        }
                    });
                } catch (final Exception error) {
                    runOnUiThread(new Runnable() {
                        public void run() {
                            messageView.setText("导出内容包失败：" + messageOf(error));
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
            messageView.append("\n（无法打开分享面板，请按上面的路径取文件）");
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
