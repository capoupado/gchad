# Android TV UX Fixes — Design Spec
**Date:** 2026-05-02

## Overview

Four focused UX improvements to the Android TV interface (`/tv` route):

1. Hardware back button navigates within the app instead of doing nothing / closing it
2. Long-pressing OK/Enter on a channel row shows a Play / Favorite action overlay
3. Favorites tab becomes fully usable once channels can be favorited via the overlay
4. Login form stays visible when the Android soft keyboard appears

Desktop UI (`/` route) is left untouched.

---

## 1. Back Button — Native Interception

### Problem
The hardware back button on the TV remote is consumed entirely by Android before reaching the WebView. Single press does nothing; double press closes the app. The existing `Escape`/`BrowserBack` `keydown` listener in Angular never fires on real hardware.

### Solution

**`src-tauri/gen/android/app/src/main/java/dev/fredol/open_tv/MainActivity.kt`**

Register an `OnBackPressedCallback` that:
- Suppresses Android's default back behavior
- Emits a Tauri event named `"back-pressed"` to the WebView window

The existing `Escape`/`BrowserBack` key path stays in place for emulator/desktop testing.

**`src/app/tv/tv-home/tv-home.component.ts`**

- `ngOnInit`: call `listen('back-pressed', handler)` from `@tauri-apps/api/event`
- Handler logic (same as existing `Escape` path):
  - Inside category (`view === 'channels'`) → `goBack()`
  - Search open → close search, return focus to nav
  - Otherwise → no-op (do not close the app)
- `ngOnDestroy`: call the unlisten function returned by `listen()`

---

## 2. Long-Press Action Menu

### Problem
The only way to favorite a channel is the Menu/ContextMenu key — not discoverable, not standard on all TV remotes. Categories and channels are treated the same way.

### Solution

**Detection — `TvListRowComponent`**

- `keydown` on Enter/OK: start a 600ms timer, set a `pressActive` flag
- `keyup` before timer fires: cancel timer → short press → emit `activate` (existing play behavior, unchanged)
- Timer fires before `keyup`: long press →
  - Only proceed if `isCategory === false`
  - Emit new `longPress` output (`EventEmitter<Channel>`)
- Menu/ContextMenu key: retained as-is (still toggles favorite directly for power users)

**Overlay — `TvHomeComponent`**

New state:
```typescript
overlayOpen = false;
overlayChannel: Channel | null = null;
overlayFocus: 0 | 1 = 0;  // 0 = Play, 1 = Favorite
```

When `longPress` fires: set `overlayChannel`, `overlayOpen = true`, `overlayFocus = 0`.

Template: absolutely-positioned overlay `div`, centered, styled with TV theme variables. Two focusable rows:
- **Play** (index 0)
- **Add to Favorites** / **Remove from Favorites** — label based on `overlayChannel.favorite`

**Keyboard handling while overlay is open**

`onKeyDown` checks `overlayOpen` first:
- `ArrowUp` / `ArrowDown` → move `overlayFocus` (clamp 0–1)
- `Enter` → activate selected option, close overlay
- `Escape` / `BrowserBack` / Tauri `back-pressed` event → close overlay, return focus to the row

When overlay closes, `document.getElementById('tv-row-' + listFocus)?.focus()` restores focus.

---

## 3. Favorites Tab

### What already works
- `ViewMode.Favorites` filter is wired up in the backend
- `toggleFavorite()` calls `favorite_channel` / `unfavorite_channel` correctly
- The ★ star renders on favorited rows

### One fix needed
When viewing the Favorites list and a channel is unfavorited via the overlay, `toggleFavorite()` currently only flips `channel.favorite` in place — the channel stays visible in the list. Add this check at the end of `toggleFavorite()`:

```typescript
if (this.view === 'favorites' && !channel.favorite) {
  this.rows = this.rows.filter(r => r.id !== channel.id);
}
```

No other changes needed.

---

## 4. Login Form — Keyboard Scroll Fix

### Problem
`tv-setup` uses `min-height: 100vh; justify-content: center; align-items: center`. When the Android soft keyboard appears and shrinks the viewport height, the form stays centered in the full height — fields slide below the visible area with no scroll.

### Solution — CSS only, no JavaScript

Change `.tv-setup` in `tv-setup.component.css`:

```css
/* Before */
min-height: 100vh;
justify-content: center;

/* After */
min-height: 100vh;
overflow-y: auto;
justify-content: flex-start;
padding-top: 10vh;
padding-bottom: 3rem;
```

- `overflow-y: auto` enables scrolling when viewport shrinks
- `padding-top: 10vh` replaces vertical centering, keeping the form visually balanced on a full TV screen
- `padding-bottom: 3rem` ensures the submit button is never clipped by the keyboard

---

## Files Changed

| File | Change |
|------|--------|
| `src-tauri/gen/android/app/src/main/java/dev/fredol/open_tv/MainActivity.kt` | `OnBackPressedCallback` → emit `back-pressed` Tauri event |
| `src/app/tv/tv-home/tv-home.component.ts` | Listen for `back-pressed` event; overlay state + keyboard handling |
| `src/app/tv/tv-home/tv-home.component.html` | Overlay template |
| `src/app/tv/tv-home/tv-home.component.css` | Overlay styles |
| `src/app/tv/tv-home/tv-list-row/tv-list-row.component.ts` | Long-press timer detection; `longPress` output |
| `src/app/tv/tv-setup/tv-setup.component.css` | Scroll-safe layout fix |

---

## Out of Scope

- Desktop UI (`/`, `/setup`, `/settings`) — left untouched
- `TvChannelTileComponent` — currently unused; left as-is
- Touch / gesture support — Android TV only, no touch needed
