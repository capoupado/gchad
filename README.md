# GigachadTV

A fast, cross-platform IPTV application built with **Tauri v2** (Rust) and **Angular 17**. Supports M3U, Xtream, and Stalker sources, plays streams via `mpv`, and includes recording, re-streaming, EPG, favorites, and custom channels.

Forked from [open-tv](https://github.com/Fredolx/open-tv) by Fredolx.

## Features

- Import channels from M3U files, M3U URLs, or Xtream sources
- Multi-source support
- Record while watching
- Re-stream channels to other devices
- EPG (Electronic Program Guide) notifications
- Favorites and custom channels
- Share custom channels
- TV remote navigation support
- Extremely low RAM usage with instant search

## Prerequisites

### All platforms

- [Node.js](https://nodejs.org/) (LTS recommended)
- [pnpm](https://pnpm.io/) — `npm install -g pnpm`
- [Rust](https://rustup.rs/) (stable toolchain)
- [Tauri CLI prerequisites](https://v2.tauri.app/start/prerequisites/) for your OS

### Media dependencies (skip on Windows — bundled in the installer)

| Platform | Command |
|---|---|
| macOS | `brew install mpv ffmpeg yt-dlp` |
| Arch | `sudo pacman -Syu mpv ffmpeg yt-dlp` |
| Fedora | `sudo dnf install mpv ffmpeg yt-dlp` (add rpmfusion first) |
| Debian/Ubuntu | `sudo apt install mpv ffmpeg yt-dlp` |
| OpenSUSE | `sudo zypper install mpv ffmpeg yt-dlp` |

### Android (only if building for Android)

1. Install [Android Studio](https://developer.android.com/studio)
2. Via SDK Manager, install:
   - Android SDK (API 24+)
   - NDK version `26.1.10909125`
3. Add Android targets to Rust:
   ```bash
   rustup target add aarch64-linux-android armv7-linux-androideabi i686-linux-android x86_64-linux-android
   ```
4. Copy `.cargo/config.toml.example` to `.cargo/config.toml` and replace `<NDK_PATH>` and `<HOST>` with your actual paths:
   - `<NDK_PATH>` example (Windows): `C:/Users/YourName/AppData/Local/Android/Sdk/ndk/26.1.10909125`
   - `<HOST>` example (Windows): `windows-x86_64` | macOS: `darwin-x86_64` | Linux: `linux-x86_64`

## Development

```bash
# Install JS dependencies
pnpm install

# Run Angular dev server only (frontend at http://localhost:4200)
pnpm start

# Run full app in dev mode (Angular + Tauri)
pnpm tauri dev

# Run unit tests
pnpm test

# Type-check Rust only
cd src-tauri && cargo check
```

## Building

### Desktop

```bash
# Full production build (all targets)
pnpm build

# Linux-specific bundles only
pnpm tauri build -- --bundles deb,rpm
```

Build artifacts:
- **Windows**: `src-tauri/target/release/bundle/msi/`
- **Linux .deb**: `src-tauri/target/release/bundle/deb/`
- **Linux .rpm**: `src-tauri/target/release/bundle/rpm/`
- **macOS**: `src-tauri/target/release/bundle/dmg/`

### Android

Use the included `deploy-android.sh` script to build and sideload to a connected device:

```bash
# Build and install release APK for armv7 (default)
./deploy-android.sh

# Build for arm64
./deploy-android.sh arm64

# Build a debug APK for arm64
./deploy-android.sh arm64 debug
```

Supported targets: `armv7`, `arm64`, `i686`, `x86_64`.

The script calls `pnpm tauri android build`, then uninstalls the old APK and installs the new one via `adb`. Make sure `adb` is in your PATH and your device has USB debugging enabled.

## Architecture

The app follows a two-layer structure:

**Frontend** (`src/app/`) — Angular 17, communicates with Rust via `invoke()` from `@tauri-apps/api/core`.

**Backend** (`src-tauri/src/`) — Rust/Tauri. IPC commands are registered in `lib.rs` via `tauri::generate_handler![]`.

### Key backend modules

| File | Responsibility |
|---|---|
| `sql.rs` | SQLite access via r2d2 connection pool, schema migrations |
| `m3u.rs` | M3U/M3U8 parsing |
| `xtream.rs` | Xtream Codes API (VOD, series, live, EPG) |
| `stalker.rs` | Stalker/MAG portal protocol |
| `mpv.rs` | Spawns and controls the mpv process |
| `restream.rs` | Local HTTP re-streaming via warp |
| `epg.rs` | EPG notification scheduling |
| `settings.rs` | App settings (stored as key-value in SQLite) |
| `types.rs` | Shared Rust types |

### Key frontend services

| File | Responsibility |
|---|---|
| `memory.service.ts` | Singleton in-memory app state |
| `error.service.ts` | Centralized error display |
| `download.service.ts` | Download progress tracking |

### Routes

| Path | Component |
|---|---|
| `/` | `HomeComponent` — main channel grid |
| `/setup` | `SetupComponent` — first-time source wizard |
| `/settings` | `SettingsComponent` — source and app settings |

### IPC pattern

```
Frontend: invoke("command_name", { args })
  → Rust: #[tauri::command] fn → Result<T, String>
```

### Database location

| Platform | Path |
|---|---|
| Windows | `%APPDATA%\dev.fredol\open-tv\data\db.sqlite` |
| macOS | `~/Library/Application Support/dev.fredol.open-tv/db.sqlite` |
| Linux | `~/.local/share/open-tv/db.sqlite` |

## Contributing

1. Fork the repo and create a branch from `main`
2. Run `pnpm install` and confirm `pnpm tauri dev` launches
3. Make your changes — keep commits focused and descriptive
4. Run `pnpm test` and `cargo check` to verify nothing is broken
5. Open a pull request with a clear description of what changed and why

If you're adding a new Tauri IPC command, register it in `src-tauri/src/lib.rs` inside `tauri::generate_handler![]`.

## Hotkeys

| Key | Action |
|---|---|
| `F1` | Help |
| `Ctrl+A` | Show all channels |
| `Ctrl+S` | Show categories |
| `Ctrl+D` | Show favorites |
| `Ctrl+F` | Search |
| `Ctrl+Q` | Toggle livestreams |
| `Ctrl+W` | Toggle movies |
| `Ctrl+E` | Toggle series |
| `Backspace` / `Esc` | Go back |
| Arrow keys / Tab | Navigation |

## License

[GPL-3.0](LICENSE)
