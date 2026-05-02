#!/usr/bin/env bash
set -e

TARGET="${1:-armv7}"
BUILD_TYPE="${2:-release}"

if [ "$BUILD_TYPE" = "debug" ]; then
  APK="src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-${TARGET}-debug.apk"
  BUILD_FLAG="--debug"
else
  APK="src-tauri/gen/android/app/build/outputs/apk/universal/release/app-universal-${TARGET}-release.apk"
  BUILD_FLAG=""
fi

PACKAGE="dev.fredol.open_tv"

echo "Building $BUILD_TYPE for $TARGET..."
COREPACK_ENABLE_STRICT=0 pnpm tauri android build $BUILD_FLAG --target "$TARGET"

echo "Uninstalling old version..."
adb uninstall "$PACKAGE" 2>/dev/null || true

echo "Installing new APK..."
adb install "$APK"

echo "Done."
