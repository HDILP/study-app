package com.studyapp.legacy;

import android.app.Activity;

/** 界面里到处都要的换算，先放在一处。 */
final class LegacyUi {
    private LegacyUi() {}

    /** dp 转 px。 */
    static int dp(Activity activity, int value) {
        return (int) (value * activity.getResources().getDisplayMetrics().density + 0.5f);
    }
}
