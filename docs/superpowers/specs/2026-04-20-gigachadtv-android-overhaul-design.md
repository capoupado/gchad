# GigachadTV — Android TV UX/UI Overhaul Design

**Date:** 2026-04-20
**Status:** Approved

## Problem

FredTV runs on AndroidTV after recent fixes (commits `6b9d7f9` → `9c444f8`) but the experience is clunky:
- Setup asks for source type, name, URL, UA, username, password — far too much for a personal IPTV install
- The 6-column card grid is hard to D-pad through for 19k+ channels
- Loading a playlist shows only a static "Adding…" button label with no feedback
- The `#0a0a1a` / `#4fc3f7` palette is bleak
- The product still says "Fred TV"

## Scope

**In:** Everything under `src/app/tv/*`. Visible branding strings everywhere.  
**Out:** Desktop Home/Setup/Settings, Rust backend, Tauri identifier/Android package.

## Design Decisions

| Question | Decision | Rationale |
| --- | --- | --- |
| Scope | TV-only | Desktop is functional; avoid blast radius |
| Rebrand | Visible strings only | Keep `dev.fredol.open-tv` identifier so existing installs/DB paths survive |
| URL enforcement | Visible read-only field pre-filled with `https://gigachadtv.in` | User can see the server; no accidental edits |
| List shape | Category-first hierarchy | 19k channels need grouping; drill-down is natural on a remote |
| Loading UX | Themed splash + rotating status text | No backend events exist; time-sequenced text is honest and informative |
| Scroll fix | Angular CDK `cdk-virtual-scroll-viewport` | Intrinsically stable scroll position; handles 19k items efficiently |
| Safety | Single WIP commit before work starts | Easy rollback with `git revert` |

## Architecture

### Setup Flow (Phase 1)

`TvSetupComponent` is simplified to 2 editable fields + 1 read-only field:
- Server: pre-filled `https://gigachadtv.in`, read-only, D-pad tabindex=-1
- Username: free text
- Password: free text

Submit builds a `Source` with auto-generated name (`gigachadtv-${username}-${random4}`) to satisfy the DB `UNIQUE INDEX index_source_name`. Calls existing `invoke("get_xtream", { source })` — no Rust changes.

First-use detection is unchanged: `get_enabled_sources` returns empty → route to `/tv/setup`. Wiping Android app data wipes the DB → setup appears again (the intended "cache cleared" behavior).

### Theme Foundation (Phase 2)

New file `src/app/tv/tv-theme.css` added to `angular.json` styles. Declares the 9-color palette as CSS custom properties plus semantic aliases (`--tv-bg`, `--tv-surface`, `--tv-border`, `--tv-primary`, `--tv-accent`, `--tv-text`, `--tv-focus`). All TV component CSS hardcoded colors are replaced with these vars.

Palette:
```
--evergreen: #081c15  (bg)
--pine-teal: #1b4332  (surface)
--dark-emerald: #2d6a4f  (surface-2)
--sea-green: #40916c  (border)
--mint-leaf-2: #52b788  (focus ring)
--mint-leaf: #74c69d  (primary)
--celadon-2: #95d5b2  (accent)
--celadon: #b7e4c7  (text-dim)
--frosted-mint: #d8f3dc  (text)
```

### Listview + Virtual Scroll (Phase 3)

`TvHomeComponent` state machine replaces the 6-column grid:

```
view: 'categories' | 'channels' | 'search' | 'favorites'
selectedCategoryId?: number
savedCategoryFocusIdx: number
```

Top nav: `All` / `Favorites` / `Search` / `⚙`

Virtual scroll via `cdk-virtual-scroll-viewport itemSize=88`. New `TvListRowComponent` renders both category rows and channel rows. `trackBy: id` ensures Angular reuses DOM on append. Pagination appended to the array; viewport position unchanged.

D-pad: `ArrowUp/Down` → focus index + `viewport.scrollToIndex(idx, 'smooth')`. `Enter` → `onActivate`. `Escape/BrowserBack` → pop state machine, restore `savedCategoryFocusIdx`.

### Themed Splash (Phase 4)

New `TvSplashComponent` — full-screen evergreen overlay with pulsing mint disc, GigachadTV wordmark, rotating status text (2.5s interval):

> "Reaching the server…" → "Parsing live channels…" → "Importing VOD…" → "Indexing series…" → "Finalizing your lineup…" → "Almost there…"

`MemoryService.TvSplash$: BehaviorSubject<{ visible: boolean }>` — raised by `TvSetupComponent.submit()` and initial `TvHomeComponent` load.

### String Rebrand (Phase 5)

10 files updated. Key: `src/index.html`, `tauri.conf.json productName + window title`, `gen/android/.../strings.xml app_name`, loading/import/setup/modals text. `DEFAULT_USER_AGENT` left as `"Fred TV"` (external UA string, not user-visible).

## Files Changed

**Modified:** `src/app/tv/tv-home/tv-home.component.*`, `src/app/tv/tv-setup/tv-setup.component.*`, `src/app/tv/tv-settings/tv-settings.component.css`, `src/app/tv/tv.module.ts`, `src/app/memory.service.ts`, `src/index.html`, `src-tauri/tauri.conf.json`, `src-tauri/gen/android/app/src/main/res/values/strings.xml`, `angular.json`, `package.json`

**New:** `src/app/tv/tv-theme.css`, `src/app/tv/tv-splash/tv-splash.component.*`, `src/app/tv/tv-home/tv-list-row/tv-list-row.component.*`

**Untouched:** `src/app/home/*`, `src/app/setup/*`, `src/app/settings/*`, all Rust backend files, all `dev.fredol.*` identifiers.

## Verification

1. `pnpm tauri dev` — desktop smoke, window title = "GigachadTV (v1.9.1)"
2. `bash deploy-android.sh` on real AndroidTV device:
   - First-run → setup screen with Username/Password only, Server read-only
   - Submit → themed splash with rotating text → land on categories list
   - D-pad through categories → enter → channel list → scroll large category without jump-to-top
   - Restart → straight to categories, no setup
   - Wipe app data → setup reappears
   - Playback via ExoPlayer — no regression
3. `cd src-tauri && cargo check` — clean
