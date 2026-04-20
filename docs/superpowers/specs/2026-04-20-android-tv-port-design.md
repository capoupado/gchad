# Android TV Port — Design Spec

**Date:** 2026-04-20
**Scope:** Personal-use Android TV / Google TV port of Fred TV (formerly Open TV)

---

## Goal

Port the core channel-viewing experience of Fred TV to Android TV / Google TV. The result is an APK installable on Android TV devices, built from the same repository as the desktop app.

**In scope:**
- Browse channels from M3U and Xtream sources
- Play live streams (in-app, fullscreen)
- Favorites (add/remove)
- Source setup (add/delete M3U and Xtream sources)
- Search / filter by group

**Out of scope:**
- Recording, download manager, re-streaming, EPG, custom channels, share/import
- Phone or tablet support (Android TV / Google TV only)

---

## Approach

**Tauri Android** — extend the existing Tauri project with an Android target. The Angular frontend is served inside a WebView; the Rust backend (SQLite, M3U/Xtream parsing) runs as a native library unchanged. A new custom Kotlin Tauri plugin wraps ExoPlayer for in-app fullscreen playback, replacing `mpv` on Android.

---

## Architecture

```
┌─────────────────────────────────┐
│   Angular TV Frontend (new)     │  /tv route, D-pad nav, 10-foot UI
│   Angular Desktop Frontend      │  existing, untouched
├─────────────────────────────────┤
│   Tauri IPC bridge              │  existing invoke() calls
├─────────────────────────────────┤
│   Rust Backend                  │  existing — sql, m3u, xtream, settings
│   ExoPlayer Tauri Plugin (new)  │  Kotlin plugin, replaces mpv on Android
├─────────────────────────────────┤
│   SQLite (r2d2/rusqlite)        │  existing, works on Android unchanged
└─────────────────────────────────┘
```

### Rust backend changes

None required for the core viewer. Platform-conditional compilation already handles:
- `tauri-plugin-single-instance` — excluded on mobile via `cfg(not(mobile))`
- Tray icon — excluded on Android via `cfg(any(target_os = "macos", target_os = "windows"))`
- `mpv` module — not called on Android; play is handled by the ExoPlayer plugin

### New: ExoPlayer Tauri Plugin

Location: `src-tauri/gen/android/app/src/main/java/.../ExoPlayerPlugin.kt`

**Commands exposed:**
- `play_tv(url: String, headers: Map<String, String>?)` — launches `PlayerActivity` fullscreen
- `stop_tv()` — finishes `PlayerActivity` if active

**Implementation details:**
- `PlayerActivity` is a separate Android `Activity` that owns the ExoPlayer instance. Using a separate Activity (rather than an in-WebView overlay) avoids z-index/rendering conflicts between the WebView and ExoPlayer's `SurfaceView` — the standard Android TV pattern.
- HTTP headers are passed via ExoPlayer's `DefaultHttpDataSource` to support Xtream streams that require authentication headers.
- The Back button on the remote finishes the Activity and returns to the channel grid.

### Rust commands reused (no changes)

`get_sources`, `get_enabled_sources`, `search` (with Filters), `favorite_channel`, `unfavorite_channel`, `source_name_exists`, `get_m3u8_from_link`, `get_xtream`, `add_custom_source`, `delete_source`, `update_source`

---

## TV Frontend

### Routing

Platform is detected at startup using Tauri's `platform()` API in `app-routing.module.ts`. On Android, the app redirects to `/tv`; on desktop, routing is untouched.

### Module structure

```
src/app/tv/
├── tv.module.ts
├── tv-routing.module.ts        — routes: /, /setup, /settings
├── tv-home/
│   ├── tv-home.component.ts    — nav bar + channel grid
│   └── tv-channel-tile/        — large logo tile component
├── tv-setup/                   — add M3U/Xtream source
└── tv-settings/                — list/delete/toggle sources
```

### Layout

**Top nav bar** (horizontal): All | Favorites | [Groups…] | 🔍 Search | ⚙ Settings

**Channel grid**: Full-width grid of large logo tiles (logo-forward, name below). Grid fills the remaining screen height.

### Channel tile

Large logo area (image or fallback icon), channel name below. Focused tile has a bright border glow. Unfocused tiles are slightly dimmed.

### D-pad navigation

| State | D-pad action | Result |
|---|---|---|
| Grid, top row | Up | Focus moves to nav bar |
| Nav bar | Down | Focus returns to grid (last tile) |
| Nav bar | Left/Right | Moves between nav items |
| Grid | Left/Right/Up/Down | Moves between tiles |
| Tile focused | OK/Select | Plays channel via `play_tv` |
| Tile focused | Menu / long OK | Context menu: Toggle Favorite |
| Nav bar focused | Back | Returns focus to grid |
| Home screen | Back | Exits app |

### Search

Uses the Android system keyboard (shown automatically when the search input is focused). No custom on-screen keyboard.

### Source setup

A simple wizard screen (accessible from Settings or shown on first launch when no sources exist):
1. Pick source type: M3U URL or Xtream
2. Enter credentials using the system keyboard
3. Confirm — triggers `get_m3u8_from_link` or `get_xtream`, then returns to the channel grid

---

## Build

### Prerequisites

```bash
# Rust Android targets
rustup target add aarch64-linux-android armv7-linux-androideabi i686-linux-android x86_64-linux-android

# Android Studio + SDK + NDK, then set:
export JAVA_HOME=...
export ANDROID_HOME=...
export NDK_HOME=$ANDROID_HOME/ndk/<version>
```

### Initialize Android project (one-time)

```bash
pnpm tauri android init
# Generates src-tauri/gen/android/
```

### Dev

```bash
pnpm tauri android dev    # runs on connected device/emulator
```

### Build APK

```bash
pnpm tauri android build
# APK: src-tauri/gen/android/app/build/outputs/apk/
```

---

## Key risks

| Risk | Mitigation |
|---|---|
| WebView performance on low-end TV hardware | Keep the Angular TV UI minimal; avoid animations/heavy transitions |
| Xtream header auth not working in ExoPlayer | Test early with `DefaultHttpDataSource` header injection |
| System keyboard UX is awkward for URL entry | Acceptable for personal use; can revisit |
| Some Cargo.toml deps may not support Android targets | `winsplit` and `shell-words` are already OS-gated; verify all other crates support `aarch64-linux-android` before building |
