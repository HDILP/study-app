#!/usr/bin/env bash
# legacy-android 纯 Java 逻辑测试 + SQLite schema 校验 + 现代端导出验证。
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
REPO_ROOT="$(cd "$ROOT/.." && pwd)"
JAVA_HOME="${JAVA_HOME:-/workspace/.toolchain/jdk17}"
export JAVA_HOME
export PATH="$JAVA_HOME/bin:$PATH"

BUILD="$ROOT/build/test"
rm -rf "$BUILD"
mkdir -p "$BUILD/classes" "$BUILD/out"

find "$ROOT/src/com/studyapp/legacy/core" -name '*.java' | sort > "$BUILD/core-sources.txt"
javac -encoding UTF-8 -d "$BUILD/classes" @"$BUILD/core-sources.txt"

find "$ROOT/tests" -name '*.java' | sort > "$BUILD/test-sources.txt"
javac -encoding UTF-8 -cp "$BUILD/classes" -d "$BUILD/classes" @"$BUILD/test-sources.txt"

java -cp "$BUILD/classes" com.studyapp.legacy.core.TestMain "$REPO_ROOT/conformance/vectors" "$ROOT/schema.sql" "$BUILD/out"

python3 "$ROOT/tests/check_schema.py" "$ROOT/schema.sql"

if command -v node >/dev/null 2>&1 && [ -f "$REPO_ROOT/packages/core/src/index.ts" ]; then
  (cd "$REPO_ROOT" && node "$ROOT/tests/verify-export.mjs" "$BUILD/out")
else
  echo "SKIP 现代端导出验证（缺少 node 或 packages/core）"
fi

echo "ALL LEGACY TESTS PASSED"
