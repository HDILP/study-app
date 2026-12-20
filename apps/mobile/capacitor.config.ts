import type { CapacitorConfig } from "@capacitor/cli";

// webDir 相对本目录解析，指向同一份 apps/web 的构建产物。
const config: CapacitorConfig = {
  appId: "com.studyapp.review",
  appName: "复习",
  webDir: "../web/dist",
  server: {
    androidScheme: "https",
  },
};

export default config;
