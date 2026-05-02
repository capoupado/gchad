# Android TV UX Fixes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix four Android TV UX issues: hardware back button navigation, long-press action menu for channels, favorites list management, and login form visibility when the soft keyboard appears.

**Architecture:** Back button is intercepted in Kotlin via `OnBackPressedCallback`, which dispatches a native DOM `CustomEvent('native-back')` to the WebView; Angular catches it via `@HostListener('window:native-back')`. Long-press is detected in `TvListRowComponent` via a 600ms `keydown`/`keyup` timer and bubbles to `TvHomeComponent` via a new `longPress` output, which shows an overlay. All changes stay inside the TV module plus `MainActivity.kt`.

**Tech Stack:** Angular 17, TypeScript, Kotlin (Android), Jasmine/Karma (Angular tests), CSS custom properties from `tv-theme.css`

**Spec:** `docs/superpowers/specs/2026-05-02-android-tv-ux-fixes-design.md`

---

## File Map

| File | Status | Responsibility |
|------|--------|---------------|
| `src-tauri/gen/android/app/src/main/java/dev/fredol/open_tv/MainActivity.kt` | Modify | Intercept hardware back button, dispatch `native-back` DOM event to WebView |
| `src/app/tv/tv-home/tv-list-row/tv-list-row.component.ts` | Modify | Add 600ms long-press timer, `longPress` EventEmitter, `keyup` handler |
| `src/app/tv/tv-home/tv-list-row/tv-list-row.component.spec.ts` | Create | Tests: short-press plays, long-press emits, categories blocked |
| `src/app/tv/tv-home/tv-home.component.ts` | Modify | Overlay state/logic, `handleOverlayKey`, `onNativeBack` HostListener, favorites pruning |
| `src/app/tv/tv-home/tv-home.component.html` | Modify | Action overlay template, wire `(longPress)` binding on list row |
| `src/app/tv/tv-home/tv-home.component.css` | Modify | Action overlay styles |
| `src/app/tv/tv-setup/tv-setup.component.css` | Modify | Scrollable login form layout |

---

## Task 1: Fix login form layout so fields stay visible when soft keyboard appears

**Files:**
- Modify: `src/app/tv/tv-setup/tv-setup.component.css`

- [ ] **Step 1: Replace the `.tv-setup` block**

The current block (lines 1–11) uses `justify-content: center` and `min-height: 100vh` with no overflow, which traps fields off-screen when the keyboard shrinks the viewport. Replace the entire block:

```css
.tv-setup {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-start;
  min-height: 100vh;
  overflow-y: auto;
  background: var(--tv-bg);
  color: var(--tv-text);
  font-family: sans-serif;
  padding: 10vh 2rem 3rem;
}
```

- [ ] **Step 2: Verify visually**

```bash
pnpm start
```

Open `http://localhost:4200/tv/setup`. The form should appear with top padding rather than perfectly centered — this is intentional. Verify no layout is broken.

- [ ] **Step 3: Commit**

```bash
git add src/app/tv/tv-setup/tv-setup.component.css
git commit -m "fix: make tv-setup form scrollable when soft keyboard appears"
```

---

## Task 2: Add long-press detection to TvListRowComponent (TDD)

**Files:**
- Modify: `src/app/tv/tv-home/tv-list-row/tv-list-row.component.ts`
- Create: `src/app/tv/tv-home/tv-list-row/tv-list-row.component.spec.ts`

- [ ] **Step 1: Write the failing tests**

Create `src/app/tv/tv-home/tv-list-row/tv-list-row.component.spec.ts`:

```typescript
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { TvListRowComponent } from './tv-list-row.component';
import { Channel } from '../../../models/channel';

describe('TvListRowComponent', () => {
  let fixture: ComponentFixture<TvListRowComponent>;
  let component: TvListRowComponent;
  const channel: Channel = {
    id: 1, name: 'HBO', image: '', url: 'http://stream/hbo', favorite: false,
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [TvListRowComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(TvListRowComponent);
    component = fixture.componentInstance;
    component.item = channel;
    component.isCategory = false;
    fixture.detectChanges();
  });

  it('emits activate on short Enter press (keyup before 600ms)', fakeAsync(() => {
    let emitted: Channel | undefined;
    component.activate.subscribe((c) => (emitted = c));
    fixture.nativeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    tick(200);
    fixture.nativeElement.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', bubbles: true }));
    tick(10);
    expect(emitted).toEqual(channel);
  }));

  it('does not emit activate on long Enter press (keyup after 600ms)', fakeAsync(() => {
    let emitted: Channel | undefined;
    component.activate.subscribe((c) => (emitted = c));
    fixture.nativeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    tick(650);
    fixture.nativeElement.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', bubbles: true }));
    tick(10);
    expect(emitted).toBeUndefined();
  }));

  it('emits longPress after 600ms Enter hold on a channel', fakeAsync(() => {
    let emitted: Channel | undefined;
    component.longPress.subscribe((c) => (emitted = c));
    fixture.nativeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    tick(600);
    expect(emitted).toEqual(channel);
  }));

  it('does not emit longPress when isCategory is true', fakeAsync(() => {
    component.isCategory = true;
    let emitted: Channel | undefined;
    component.longPress.subscribe((c) => (emitted = c));
    fixture.nativeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    tick(600);
    expect(emitted).toBeUndefined();
  }));

  it('still emits favoriteToggled on ContextMenu key', () => {
    let emitted: Channel | undefined;
    component.favoriteToggled.subscribe((c) => (emitted = c));
    fixture.nativeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'ContextMenu', bubbles: true }));
    expect(emitted).toEqual(channel);
  });
});
```

- [ ] **Step 2: Run tests to confirm they fail**

```bash
pnpm test --include="**/tv-list-row.component.spec.ts"
```

Expected: compile error — `longPress` does not exist on type `TvListRowComponent`.

- [ ] **Step 3: Implement long-press detection**

Replace the full contents of `src/app/tv/tv-home/tv-list-row/tv-list-row.component.ts`:

```typescript
import { Component, EventEmitter, HostListener, Input, OnDestroy, Output } from '@angular/core';
import { Channel } from '../../../models/channel';

const LONG_PRESS_MS = 600;

@Component({
  selector: 'app-tv-list-row',
  templateUrl: './tv-list-row.component.html',
  styleUrl: './tv-list-row.component.css',
})
export class TvListRowComponent implements OnDestroy {
  @Input() item!: Channel;
  @Input() focused = false;
  @Input() rowId = '';
  @Input() isCategory = false;
  @Output() activate = new EventEmitter<Channel>();
  @Output() favoriteToggled = new EventEmitter<Channel>();
  @Output() longPress = new EventEmitter<Channel>();

  private pressTimer: ReturnType<typeof setTimeout> | null = null;

  @HostListener('keydown', ['$event'])
  onKeyDown(event: KeyboardEvent) {
    if (event.key === 'Enter') {
      event.preventDefault();
      event.stopPropagation();
      if (this.pressTimer !== null) return;
      this.pressTimer = setTimeout(() => {
        this.pressTimer = null;
        if (!this.isCategory) {
          this.longPress.emit(this.item);
        }
      }, LONG_PRESS_MS);
    } else if (event.key === 'ContextMenu' || event.key === 'Menu') {
      event.preventDefault();
      event.stopPropagation();
      this.favoriteToggled.emit(this.item);
    }
  }

  @HostListener('keyup', ['$event'])
  onKeyUp(event: KeyboardEvent) {
    if (event.key === 'Enter' && this.pressTimer !== null) {
      clearTimeout(this.pressTimer);
      this.pressTimer = null;
      this.activate.emit(this.item);
    }
  }

  ngOnDestroy() {
    if (this.pressTimer !== null) {
      clearTimeout(this.pressTimer);
    }
  }
}
```

- [ ] **Step 4: Run tests to confirm they all pass**

```bash
pnpm test --include="**/tv-list-row.component.spec.ts"
```

Expected: 5 tests PASS.

- [ ] **Step 5: Commit**

```bash
git add src/app/tv/tv-home/tv-list-row/tv-list-row.component.ts \
        src/app/tv/tv-home/tv-list-row/tv-list-row.component.spec.ts
git commit -m "feat: add long-press detection to tv-list-row (600ms timer)"
```

---

## Task 3: Add action overlay logic and back-button listener to TvHomeComponent

**Files:**
- Modify: `src/app/tv/tv-home/tv-home.component.ts`

- [ ] **Step 1: Add overlay state fields**

After line 48 (`private loadingMore = false;`) and before `readonly ROW_HEIGHT`, add:

```typescript
overlayOpen = false;
overlayChannel: Channel | null = null;
overlayFocus: 0 | 1 = 0;
```

- [ ] **Step 2: Add overlay methods**

After the closing brace of `toggleFavorite()` (after line 197), insert these four methods:

```typescript
onLongPress(channel: Channel) {
  this.overlayChannel = channel;
  this.overlayFocus = 0;
  this.overlayOpen = true;
}

closeOverlay() {
  this.overlayOpen = false;
  this.overlayChannel = null;
  setTimeout(() => this.focusListRow(this.listFocus), 50);
}

async overlayActivate() {
  if (!this.overlayChannel) return;
  const channel = this.overlayChannel;
  const action = this.overlayFocus === 0 ? 'play' : 'favorite';
  this.overlayOpen = false;
  this.overlayChannel = null;
  if (action === 'play') {
    await this.playChannel(channel);
  } else {
    await this.toggleFavorite(channel);
  }
  setTimeout(() => this.focusListRow(this.listFocus), 50);
}

handleOverlayKey(event: KeyboardEvent) {
  event.preventDefault();
  switch (event.key) {
    case 'ArrowUp':
      this.overlayFocus = 0;
      break;
    case 'ArrowDown':
      this.overlayFocus = 1;
      break;
    case 'Enter':
      this.overlayActivate();
      break;
    case 'Escape':
    case 'BrowserBack':
      this.closeOverlay();
      break;
  }
}
```

- [ ] **Step 3: Update `onKeyDown` to intercept all keys when overlay is open**

Replace `onKeyDown` (lines 227–237) with:

```typescript
@HostListener('window:keydown', ['$event'])
onKeyDown(event: KeyboardEvent) {
  const tag = (document.activeElement as HTMLElement)?.tagName?.toLowerCase();
  if (tag === 'input') return;

  if (this.overlayOpen) {
    this.handleOverlayKey(event);
    return;
  }

  if (this.focusArea === 'nav') {
    this.handleNavKey(event);
  } else {
    this.handleListKey(event);
  }
}
```

- [ ] **Step 4: Add `onNativeBack` HostListener for the Android back button**

Add this method after `onKeyDown`:

```typescript
@HostListener('window:native-back')
onNativeBack() {
  if (this.overlayOpen) {
    this.closeOverlay();
    return;
  }
  if (this.view === 'channels' || this.filters.group_id) {
    this.goBack();
  } else if (this.showSearch) {
    this.showSearch = false;
    this.searchQuery = '';
    this.focusArea = 'nav';
    this.focusNavItem();
  }
}
```

- [ ] **Step 5: Fix `toggleFavorite` to prune unfavorited channels from the Favorites view**

Replace `toggleFavorite` (lines 185–197) with:

```typescript
async toggleFavorite(channel: Channel) {
  try {
    if (channel.favorite) {
      await invoke('unfavorite_channel', { channel_id: channel.id });
      channel.favorite = false;
      if (this.view === 'favorites') {
        this.rows = this.rows.filter((r) => r.id !== channel.id);
      }
    } else {
      await invoke('favorite_channel', { channel_id: channel.id });
      channel.favorite = true;
    }
  } catch (e) {
    this.error.handleError(e, 'Failed to update favorite');
  }
}
```

- [ ] **Step 6: Commit**

```bash
git add src/app/tv/tv-home/tv-home.component.ts
git commit -m "feat: add overlay logic, native-back listener, and favorites pruning to tv-home"
```

---

## Task 4: Add action overlay template and styles

**Files:**
- Modify: `src/app/tv/tv-home/tv-home.component.html`
- Modify: `src/app/tv/tv-home/tv-home.component.css`

- [ ] **Step 1: Wire the `longPress` output on the list row**

In `tv-home.component.html`, replace the `<app-tv-list-row ...>` element (lines 31–40) with:

```html
<app-tv-list-row
  *cdkVirtualFor="let item of rows; trackBy: trackById; let i = index"
  [item]="item"
  [rowId]="'tv-row-' + i"
  [focused]="i === listFocus"
  [isCategory]="isCategories"
  (focus)="focusArea = 'list'; listFocus = i"
  (activate)="onActivate($event)"
  (favoriteToggled)="toggleFavorite($event)"
  (longPress)="onLongPress($event)"
></app-tv-list-row>
```

- [ ] **Step 2: Add overlay template**

In `tv-home.component.html`, add this block immediately before the closing `</div>` of `.tv-root` (after the `cdk-virtual-scroll-viewport` closing tag):

```html
<div *ngIf="overlayOpen && overlayChannel" class="tv-overlay-backdrop" (click)="closeOverlay()">
  <div class="tv-overlay" (click)="$event.stopPropagation()">
    <div class="tv-overlay-title">{{ overlayChannel!.name }}</div>
    <div
      class="tv-overlay-option"
      [class.focused]="overlayFocus === 0"
      (click)="overlayFocus = 0; overlayActivate()"
    >▶&nbsp; Play</div>
    <div
      class="tv-overlay-option"
      [class.focused]="overlayFocus === 1"
      (click)="overlayFocus = 1; overlayActivate()"
    >{{ overlayChannel!.favorite ? '★&nbsp; Remove from Favorites' : '☆&nbsp; Add to Favorites' }}</div>
  </div>
</div>
```

- [ ] **Step 3: Add overlay styles**

Append to the end of `tv-home.component.css`:

```css
/* --- Action overlay --- */
.tv-overlay-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(8, 28, 21, 0.75);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 100;
}

.tv-overlay {
  background: var(--tv-surface);
  border: 2px solid var(--tv-border);
  border-radius: 12px;
  padding: 2rem 2.5rem;
  min-width: 360px;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.tv-overlay-title {
  font-size: 1.3rem;
  font-weight: 700;
  color: var(--tv-text);
  margin-bottom: 0.5rem;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 420px;
}

.tv-overlay-option {
  font-size: 1.3rem;
  color: var(--tv-text-dim);
  padding: 0.65rem 1.25rem;
  border-radius: 8px;
  border: 2px solid transparent;
  cursor: pointer;
  transition: all 0.1s;
}

.tv-overlay-option.focused {
  border-color: var(--tv-focus);
  color: var(--tv-text);
  background: var(--tv-surface-2);
}
```

- [ ] **Step 4: Verify no console errors**

```bash
pnpm start
```

Open `http://localhost:4200`. Confirm the app loads without errors. The overlay won't show in the browser since it requires long-pressing a row on the TV remote, but there should be no TypeScript or template compilation errors.

- [ ] **Step 5: Commit**

```bash
git add src/app/tv/tv-home/tv-home.component.html \
        src/app/tv/tv-home/tv-home.component.css
git commit -m "feat: add action overlay template and styles to tv-home"
```

---

## Task 5: Intercept Android hardware back button in MainActivity.kt

**Files:**
- Modify: `src-tauri/gen/android/app/src/main/java/dev/fredol/open_tv/MainActivity.kt`

- [ ] **Step 1: Replace the full file**

```kotlin
package dev.fredol.open_tv

import android.os.Bundle
import androidx.activity.OnBackPressedCallback
import androidx.activity.enableEdgeToEdge

class MainActivity : TauriActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)

    onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
      override fun handleOnBackPressed() {
        webView?.evaluateJavascript(
          "window.dispatchEvent(new CustomEvent('native-back'))",
          null
        )
      }
    })
  }
}
```

> **Note:** `webView` is a `protected` field inherited from `TauriActivity` → `WebviewActivity` (the `app.tauri` base class). If the Kotlin build fails with "unresolved reference: webView", check the superclass by looking at the AAR source or run `./gradlew dependencies` in `src-tauri/gen/android/` and find the field name on `WebviewActivity`.

- [ ] **Step 2: Build to verify Kotlin compiles**

```bash
pnpm tauri android build --apk
```

Expected: the Gradle build completes with no Kotlin compilation errors. (Runtime behavior requires testing on a real device — see Step 3.)

- [ ] **Step 3: Test on device**

Install the APK on an Android TV device or emulator. Navigate into any category, then press the physical back button on the remote. Expected:
- Single back press inside a category → returns to the categories list
- Single back press at the top level → does nothing (app stays open)
- The app never closes on a single back press

- [ ] **Step 4: Commit**

```bash
git add src-tauri/gen/android/app/src/main/java/dev/fredol/open_tv/MainActivity.kt
git commit -m "feat: intercept Android back button and dispatch native-back DOM event"
```

---

## Completion Checklist

After all tasks are done, verify:

- [ ] Login form fields are visible when the soft keyboard is open (TV setup screen)
- [ ] Long-pressing OK/Enter on a channel row shows the Play / Favorite overlay
- [ ] Long-pressing OK/Enter on a category row does NOT show the overlay
- [ ] Short-pressing OK/Enter on a channel still plays immediately (no regression)
- [ ] "Add to Favorites" in the overlay adds the channel; it appears with ★ in the list
- [ ] "Remove from Favorites" in the overlay removes the channel; it disappears from the Favorites tab
- [ ] The Favorites tab shows all favorited channels when navigated to
- [ ] Back button inside a category returns to the categories list
- [ ] Back button on the categories/favorites/search screen does nothing (app stays open)
- [ ] Escape key on emulator/browser still works for back navigation (regression check)
- [ ] All existing Angular unit tests still pass: `pnpm test`
