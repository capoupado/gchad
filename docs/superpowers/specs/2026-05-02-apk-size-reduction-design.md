# APK Size Reduction — Design Spec

**Date:** 2026-05-02
**Status:** Approved

## Goal

Reduce the Android APK size from ~220–373 MB (debug, per-ABI) to the smallest practical size for sideloaded installs. Both `arm64-v8a` and `armeabi-v7a` must be supported.

## Approach

Two complementary changes: switch to release builds (biggest win), and exclude desktop-only Rust dependencies on Android (secondary win).

---

## Section 1 — Release build + signing

### Gradle signing config

`src-tauri/gen/android/app/build.gradle.kts` gets a `signingConfigs` block using the standard Android debug keystore so release APKs can be installed via `adb install` without a production keystore:

```kotlin
signingConfigs {
    create("debugKey") {
        storeFile = file(System.getProperty("user.home") + "/.android/debug.keystore")
        storePassword = "android"
        keyAlias = "androiddebugkey"
        keyPassword = "android"
    }
}
```

The existing `release` build type gets `signingConfig = signingConfigs.getByName("debugKey")`.

This activates R8/ProGuard (already `isMinifyEnabled = true` in the existing release config), strips debug symbols, and produces a signed APK — expected to drop from ~220 MB to ~20–40 MB per ABI.

### Updated deploy script (`deploy-android.sh`)

- Add a `--release` / `--debug` flag (default: `--release`)
- Swap the APK path to `apk/universal/release/app-universal-<abi>-release.apk` when building release
- Keep `--debug` path as fallback for development iteration

---

## Section 2 — Conditional Rust dependencies

### `Cargo.toml`

Move the following deps under `[target.'cfg(not(target_os = "android"))'.dependencies]`:

| Dependency | Reason excluded on Android |
|---|---|
| `warp` | HTTP server for restreaming — not used on Android |
| `if-addrs` | Network interface enumeration — restream only |
| `tokio-util` | Byte streaming used only by restream |
| `which` | Finds mpv/ffmpeg/yt-dlp — no binaries on Android |
| `tauri-plugin-shell` | Spawns mpv process — not used on Android |

### `src-tauri/src/lib.rs`

- Wrap `pub mod mpv;` and `pub mod restream;` declarations with `#[cfg(not(target_os = "android"))]`
- Wrap `tauri_plugin_shell::init()` call with `#[cfg(not(target_os = "android"))]`
- Add `#[cfg(not(target_os = "android"))]` to each of the following command handler functions:
  - `play`, `cancel_play`, `abort_download` (mpv playback)
  - `start_restream`, `stop_restream`, `watch_self`, `get_network_info`, `share_restream`
- In `tauri::generate_handler![]`, prefix each of those same entries with `#[cfg(not(target_os = "android"))]` — Tauri 2's `generate_handler!` macro accepts cfg attributes on individual items inside the macro call

---

## Out of scope

- tokio feature narrowing (Approach C) — diminishing returns, real compile-break risk
- Production keystore / Play Store signing
- Removing ExoPlayer or media3 dependencies (needed for Android playback)
