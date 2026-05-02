#!/usr/bin/env bash
set -e

TARGET="${1:-armv7}"
BUILD_TYPE="${2:-release}"

# Map Tauri target names to the ABI names used in APK filenames
case "$TARGET" in
  armv7)  ABI="armeabi-v7a" ;;
  arm64)  ABI="arm64-v8a"   ;;
  *)      ABI="$TARGET"     ;;
esac

if [ "$BUILD_TYPE" = "debug" ]; then
  APK="src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-${ABI}-debug.apk"
  BUILD_FLAG="--debug"
else
  APK="src-tauri/gen/android/app/build/outputs/apk/universal/release/app-universal-${ABI}-release.apk"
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
