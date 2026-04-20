# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What This Is

Fred TV (formerly Open TV) is a cross-platform IPTV desktop application built with **Tauri v2** (Rust backend) + **Angular 17** (frontend). It supports M3U, Xtream, and Stalker sources, plays streams via `mpv`, and supports recording, re-streaming, EPG, favorites, and custom channels.

## Commands

### Development
```bash
pnpm install          # Install JS dependencies (uses pnpm, not npm)
pnpm start            # Angular dev server only (http://localhost:4200)
pnpm tauri dev        # Full app in dev mode (starts Angular + Tauri)
```

### Build
```bash
pnpm build            # Full production build (all targets)
pnpm tauri build -- --bundles deb,rpm   # Linux-specific bundles
```

### Testing
```bash
pnpm test             # Run Angular/Karma unit tests (opens browser)
```

### Rust backend only
```bash
cd src-tauri && cargo check    # Type-check Rust without building
cd src-tauri && cargo test     # Run Rust tests
```

## Architecture

### Two-layer structure

**Frontend** (`src/app/`) — Angular 17, communicates with Rust via `invoke()` from `@tauri-apps/api/core`.

**Backend** (`src-tauri/src/`) — Rust/Tauri. All IPC commands are registered in `lib.rs` via `tauri::generate_handler![]`. Each command maps to a function in a domain module.

### Key backend modules (`src-tauri/src/`)
- `sql.rs` — All SQLite access via r2d2 connection pool. DB is stored in the OS app data dir (`dev.fredol.open-tv`). Uses `rusqlite_migration` for schema migrations. Page size is 36 channels.
- `m3u.rs` — M3U/M3U8 file and URL parsing
- `xtream.rs` — Xtream Codes API (VOD, series, live, EPG)
- `stalker.rs` — Stalker/MAG portal protocol
- `mpv.rs` — Spawns and controls mpv process for playback/recording
- `restream.rs` — Local HTTP re-streaming via `warp` server
- `epg.rs` — EPG notification scheduling
- `share.rs` — Import/export of custom channels, groups, sources
- `settings.rs` — App settings read/write (stored in SQLite `settings` table as key-value)
- `utils.rs` — Source refresh, download, backup/restore favorites
- `types.rs` — All shared Rust types (Channel, Source, Filters, Settings, etc.)

### Key frontend services (`src/app/`)
- `memory.service.ts` — Singleton service acting as in-memory app state (sources map, sort state, loading flags, active downloads, EPG IDs, modal refs). Most components inject this.
- `error.service.ts` — Centralized error display
- `download.service.ts` — Manages download progress and state

### Frontend routes
- `/` → `HomeComponent` — Main channel grid with search, sort, and filter controls
- `/setup` → `SetupComponent` — First-time source setup wizard
- `/settings` → `SettingsComponent` — Source management and app settings

### Frontend components pattern
All modals are NgBootstrap modals (`NgbModal`). Each modal lives in its own folder with `.component.ts/html/css/spec.ts`. Context menus use Angular Material (`MatMenu`). Toasts use `ngx-toastr`.

### IPC pattern
Frontend calls `invoke("command_name", { arg1, arg2 })` → Rust `#[tauri::command]` function → returns `Result<T, String>` where errors are stringified via `map_err_frontend()`.

### Database location
- Linux: `~/.local/share/open-tv/db.sqlite`
- macOS: `~/Library/Application Support/dev.fredol.open-tv/db.sqlite`
- Windows: `%APPDATA%\dev.fredol\open-tv\data\db.sqlite`

### Platform-specific notes
- Tray icon only on Windows and macOS (conditionally compiled with `cfg`)
- `tauri-plugin-single-instance` is excluded on mobile targets
- Windows build bundles mpv, ffmpeg, and yt-dlp; other platforms require them installed separately
- The `stalker.rs` module exists but Stalker source type support may be partial

### Build artifacts
- Windows: `src-tauri/target/release/bundle/msi/`
- Linux deb: `src-tauri/target/release/bundle/deb/`
- Linux rpm: `src-tauri/target/release/bundle/rpm/`
- macOS: `src-tauri/target/release/bundle/dmg/`
