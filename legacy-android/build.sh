#!/usr/bin/env bash
# 手工构建 Android 4.4（API 19）legacy APK：aapt2 link -> javac -> d8 -> zip -> zipalign -> apksigner（v1+v2）。
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
JAVA_HOME="${JAVA_HOME:-/workspace/.toolchain/jdk17}"
ANDROID_HOME="${ANDROID_HOME:-/workspace/.toolchain/android-sdk}"
BUILD_TOOLS="$ANDROID_HOME/build-tools/34.0.0"
ANDROID_JAR="$ANDROID_HOME/platforms/android-19/android.jar"
export JAVA_HOME
export ANDROID_HOME
export PATH="$JAVA_HOME/bin:$BUILD_TOOLS:$PATH"

if [ ! -f "$ANDROID_JAR" ]; then
  echo "找不到 Android API 19 平台包：$ANDROID_JAR" >&2
  exit 1
fi

OUT="$ROOT/build"
rm -rf "$OUT"
mkdir -p "$OUT/gen" "$OUT/classes" "$OUT/dex" "$OUT/compiled"

echo "==> aapt2 compile/link"
aapt2 compile --dir "$ROOT/res" -o "$OUT/compiled"
aapt2 link -o "$OUT/unsigned-raw.apk" \
  --manifest "$ROOT/AndroidManifest.xml" \
  -I "$ANDROID_JAR" \
  --java "$OUT/gen" \
  "$OUT/compiled"/*.flat

echo "==> javac (source/target 8, bootclasspath android-19)"
{
  find "$ROOT/src" -name '*.java' | sort
  find "$OUT/gen" -name '*.java' | sort
} > "$OUT/sources.txt"
javac -encoding UTF-8 -source 8 -target 8 \
  -bootclasspath "$ANDROID_JAR" \
  -d "$OUT/classes" \
  @"$OUT/sources.txt"

echo "==> d8"
find "$OUT/classes" -name '*.class' | sort > "$OUT/classes.txt"
d8 --min-api 19 --lib "$ANDROID_JAR" --output "$OUT/dex" @"$OUT/classes.txt"
cp "$OUT/dex/classes.dex" "$OUT/classes.dex"

echo "==> 打包 classes.dex"
(cd "$OUT" && zip -q -j unsigned-raw.apk classes.dex)

echo "==> zipalign"
zipalign -f 4 "$OUT/unsigned-raw.apk" "$OUT/aligned.apk"

KEYSTORE="$OUT/legacy-debug.keystore"
echo "==> 生成临时签名密钥（build/ 内，不提交）"
keytool -genkeypair -keystore "$KEYSTORE" \
  -storepass android -keypass android -alias legacy \
  -keyalg RSA -keysize 2048 -validity 10000 \
  -dname "CN=Study App Legacy,O=Study App,C=CN" >/dev/null 2>&1

echo "==> apksigner（同时启用 v1 与 v2 签名）"
apksigner sign \
  --ks "$KEYSTORE" \
  --ks-pass pass:android --key-pass pass:android --ks-key-alias legacy \
  --min-sdk-version 19 \
  --v1-signing-enabled true --v2-signing-enabled true \
  --out "$OUT/legacy-app.apk" "$OUT/aligned.apk"

echo "==> 验证签名"
apksigner verify --verbose --print-certs "$OUT/legacy-app.apk"

echo "==> 验证清单（package / minSdkVersion）"
"$BUILD_TOOLS/aapt" d badging "$OUT/legacy-app.apk" | grep -E "^(package:|sdkVersion:|targetSdkVersion:|application-label:)" || true

echo "APK: $OUT/legacy-app.apk"
