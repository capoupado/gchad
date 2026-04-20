#!/usr/bin/env bash
set -e

APK="src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-armeabi-v7a-debug.apk"
PACKAGE="dev.fredol.open_tv"
TARGET="${1:-armv7}"

echo "Building for $TARGET..."
COREPACK_ENABLE_STRICT=0 pnpm tauri android build --debug --target "$TARGET"

echo "Uninstalling old version..."
adb uninstall "$PACKAGE" 2>/dev/null || true

echo "Installing new APK..."
adb install "$APK"

echo "Done."
