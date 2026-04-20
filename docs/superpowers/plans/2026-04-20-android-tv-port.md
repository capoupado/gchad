# Android TV Port Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build an Android TV APK for Fred TV that browses M3U/Xtream channels, plays streams via ExoPlayer, and supports favorites — all in a D-pad-navigable 10-foot UI built with Tauri Android + Angular.

**Architecture:** Tauri Android target is added to the existing project. A new Kotlin plugin (`ExoPlayerPlugin`) wraps ExoPlayer for in-app fullscreen playback. A new Angular TV module (`src/app/tv/`) provides the 10-foot UI; the existing desktop routes and Rust backend are untouched.

**Tech Stack:** Tauri v2 (Android target), Rust (unchanged backend), Angular 17, Kotlin, AndroidX Media3 (ExoPlayer successor), SQLite (r2d2/rusqlite, unchanged)

---

## File Map

**New — Kotlin/Android** (paths relative to repo root, created after `tauri android init`):
- `src-tauri/gen/android/app/build.gradle` — add Media3 deps (modify)
- `src-tauri/gen/android/app/src/main/AndroidManifest.xml` — register PlayerActivity (modify)
- `src-tauri/gen/android/app/src/main/java/<pkg>/MainActivity.kt` — register plugin (modify)
- `src-tauri/gen/android/app/src/main/java/<pkg>/ExoPlayerPlugin.kt` — Tauri plugin (create)
- `src-tauri/gen/android/app/src/main/java/<pkg>/PlayerActivity.kt` — ExoPlayer host (create)
- `src-tauri/gen/android/app/src/main/res/layout/activity_player.xml` — player layout (create)

> `<pkg>` is the Java package path discovered in `MainActivity.kt` after init. For this project it is `dev/fredol/open_tv`.

**New — Rust:**
- `src-tauri/src/lib.rs` — add `is_android` command + register exoplayer plugin on Android (modify)

**New — Angular:**
- `src/app/tv/tv.module.ts`
- `src/app/tv/tv-routing.module.ts`
- `src/app/tv/tv-home/tv-home.component.{ts,html,css}`
- `src/app/tv/tv-home/tv-channel-tile/tv-channel-tile.component.{ts,html,css,spec.ts}`
- `src/app/tv/tv-setup/tv-setup.component.{ts,html,css,spec.ts}`
- `src/app/tv/tv-settings/tv-settings.component.{ts,html,css,spec.ts}`

**Modified — Angular:**
- `src/app/app-routing.module.ts` — add `/tv` lazy route + platform redirect
- `src/app/app.component.ts` — call `is_android` on init and redirect

---

## Task 1: Android toolchain setup + `tauri android init`

**Files:** none (environment setup)

- [ ] **Step 1: Add Rust Android targets**

```bash
rustup target add aarch64-linux-android armv7-linux-androideabi i686-linux-android x86_64-linux-android
```

Expected: `info: component 'rust-std' for target 'aarch64-linux-android' is up to date` (or similar)

- [ ] **Step 2: Verify Android SDK environment**

Install Android Studio if not present. Then confirm these env vars are set (add to your shell profile):

```bash
export JAVA_HOME="$HOME/Android/studio/jbr"  # adjust to your Android Studio JBR path
export ANDROID_HOME="$HOME/Android/Sdk"
export NDK_HOME="$ANDROID_HOME/ndk/$(ls $ANDROID_HOME/ndk | tail -1)"
echo "JAVA_HOME=$JAVA_HOME"
echo "ANDROID_HOME=$ANDROID_HOME"
echo "NDK_HOME=$NDK_HOME"
```

Expected: all three paths print non-empty and exist on disk.

- [ ] **Step 3: Initialize the Android project**

```bash
cd A:/Dev/open-tv
pnpm tauri android init
```

Expected: `src-tauri/gen/android/` directory is created containing `app/`, `buildSrc/`, `gradle/`, etc.

- [ ] **Step 4: Confirm the generated package name**

```bash
grep "package " src-tauri/gen/android/app/src/main/java/dev/fredol/open_tv/MainActivity.kt | head -1
```

Expected output: `package dev.fredol.open_tv` (adjust `<pkg>` in all subsequent tasks if different)

- [ ] **Step 5: Verify the project compiles for Android (may take 10+ min first run)**

```bash
pnpm tauri android build --debug 2>&1 | tail -20
```

Expected: `Finished` or `BUILD SUCCESSFUL`. Fix any missing SDK/NDK errors before proceeding.

- [ ] **Step 6: Commit**

```bash
git add src-tauri/gen/android
git commit -m "feat: initialize Tauri Android project"
```

---

## Task 2: Add `is_android` Rust command

**Files:**
- Modify: `src-tauri/src/lib.rs`

- [ ] **Step 1: Add the command function**

At the bottom of `src-tauri/src/lib.rs`, just before the final closing brace, add:

```rust
#[tauri::command]
fn is_android() -> bool {
    cfg!(target_os = "android")
}
```

- [ ] **Step 2: Register in the invoke handler**

In `lib.rs`, find `tauri::generate_handler![` and add `is_android` to the list:

```rust
tauri::generate_handler![
    // ... existing commands ...
    is_android,
]
```

- [ ] **Step 3: Verify it compiles**

```bash
cd src-tauri && cargo check
```

Expected: `Finished` with no errors.

- [ ] **Step 4: Commit**

```bash
git add src-tauri/src/lib.rs
git commit -m "feat: add is_android Tauri command for platform detection"
```

---

## Task 3: Register ExoPlayer Rust mobile plugin stub

**Files:**
- Modify: `src-tauri/src/lib.rs`

The ExoPlayer plugin lives in Kotlin, but Tauri's plugin router needs a Rust-side declaration to route `invoke("plugin:exoplayer|...")` calls to the Android implementation.

- [ ] **Step 1: Add the plugin module in lib.rs**

Add this block near the top of `src-tauri/src/lib.rs`, after the existing `pub mod` declarations:

```rust
#[cfg(target_os = "android")]
mod exoplayer_plugin {
    use tauri::{plugin::{Builder, TauriPlugin}, Runtime};
    pub fn init<R: Runtime>() -> TauriPlugin<R> {
        Builder::new("exoplayer").build()
    }
}
```

- [ ] **Step 2: Register the plugin in the builder**

In the `run()` function in `lib.rs`, find `tauri::Builder::default()` and add the plugin registration after the existing `.plugin(...)` calls but before `.invoke_handler(...)`:

```rust
#[cfg(target_os = "android")]
.plugin(exoplayer_plugin::init())
```

The builder chain should look like:

```rust
pub fn run() {
    let mut builder = tauri::Builder::default()
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_dialog::init());

    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    {
        builder = builder.plugin(tauri_plugin_single_instance::init(|app, _, _| {
            let window = app.get_webview_window("main").expect("no main window");
            let _ = window.unminimize();
            let _ = window.show();
            let _ = window.set_focus();
        }));
    }

    #[cfg(target_os = "android")]
    {
        builder = builder.plugin(exoplayer_plugin::init());
    }

    builder
        .invoke_handler(tauri::generate_handler![ /* existing list */ ])
        // ...rest of existing setup
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
```

> Note: the existing code has a single `tauri::Builder::default()` chain. Restructure it into a `let mut builder` pattern so `cfg` blocks can conditionally add plugins. Be careful not to remove any existing plugins.

- [ ] **Step 3: Verify it compiles for both desktop and Android targets**

```bash
cd src-tauri && cargo check
cd src-tauri && cargo check --target aarch64-linux-android
```

Expected: `Finished` for both.

- [ ] **Step 4: Commit**

```bash
git add src-tauri/src/lib.rs
git commit -m "feat: register ExoPlayer Tauri plugin stub for Android"
```

---

## Task 4: Add Media3/ExoPlayer dependencies

**Files:**
- Modify: `src-tauri/gen/android/app/build.gradle`

- [ ] **Step 1: Add Media3 dependencies**

Open `src-tauri/gen/android/app/build.gradle`. Find the `dependencies { }` block and add:

```groovy
dependencies {
    // existing dependencies...

    def media3_version = "1.3.1"
    implementation "androidx.media3:media3-exoplayer:$media3_version"
    implementation "androidx.media3:media3-ui:$media3_version"
    implementation "androidx.media3:media3-exoplayer-hls:$media3_version"
}
```

- [ ] **Step 2: Sync Gradle**

```bash
cd src-tauri/gen/android
./gradlew dependencies --configuration releaseRuntimeClasspath 2>&1 | grep "media3" | head -10
```

Expected: lines containing `media3-exoplayer`, `media3-ui`, `media3-exoplayer-hls`.

- [ ] **Step 3: Commit**

```bash
git add src-tauri/gen/android/app/build.gradle
git commit -m "feat: add AndroidX Media3/ExoPlayer dependencies"
```

---

## Task 5: Create PlayerActivity layout and Kotlin class

**Files:**
- Create: `src-tauri/gen/android/app/src/main/res/layout/activity_player.xml`
- Create: `src-tauri/gen/android/app/src/main/java/dev/fredol/open_tv/PlayerActivity.kt`
- Modify: `src-tauri/gen/android/app/src/main/AndroidManifest.xml`

- [ ] **Step 1: Create the player layout**

Create `src-tauri/gen/android/app/src/main/res/layout/activity_player.xml`:

```xml
<?xml version="1.0" encoding="utf-8"?>
<FrameLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:background="#000000">

    <androidx.media3.ui.PlayerView
        android:id="@+id/player_view"
        android:layout_width="match_parent"
        android:layout_height="match_parent"
        android:focusable="true"
        android:focusableInTouchMode="true" />

</FrameLayout>
```

- [ ] **Step 2: Create PlayerActivity.kt**

Create `src-tauri/gen/android/app/src/main/java/dev/fredol/open_tv/PlayerActivity.kt`:

```kotlin
package dev.fredol.open_tv

import android.app.Activity
import android.os.Bundle
import android.view.KeyEvent
import android.view.WindowManager
import androidx.media3.common.MediaItem
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.DefaultHttpDataSource
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import androidx.media3.ui.PlayerView

@UnstableApi
class PlayerActivity : Activity() {

    private lateinit var player: ExoPlayer
    private lateinit var playerView: PlayerView

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        setContentView(R.layout.activity_player)

        val url = intent.getStringExtra("url") ?: run { finish(); return }

        @Suppress("UNCHECKED_CAST")
        val headers = (intent.getSerializableExtra("headers") as? HashMap<String, String>)
            ?: HashMap()

        playerView = findViewById(R.id.player_view)

        val dataSourceFactory = DefaultHttpDataSource.Factory()
            .setDefaultRequestProperties(headers)

        player = ExoPlayer.Builder(this)
            .setMediaSourceFactory(DefaultMediaSourceFactory(dataSourceFactory))
            .build()

        playerView.player = player
        player.setMediaItem(MediaItem.fromUri(url))
        player.prepare()
        player.playWhenReady = true
    }

    override fun onKeyDown(keyCode: Int, event: KeyEvent?): Boolean {
        return when (keyCode) {
            KeyEvent.KEYCODE_BACK, KeyEvent.KEYCODE_ESCAPE -> {
                finish()
                true
            }
            KeyEvent.KEYCODE_MEDIA_PAUSE,
            KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE -> {
                if (player.isPlaying) player.pause() else player.play()
                true
            }
            KeyEvent.KEYCODE_MEDIA_STOP -> {
                finish()
                true
            }
            else -> super.onKeyDown(keyCode, event)
        }
    }

    override fun onStop() {
        super.onStop()
        player.pause()
    }

    override fun onDestroy() {
        super.onDestroy()
        player.release()
    }
}
```

- [ ] **Step 3: Register PlayerActivity in AndroidManifest.xml**

Open `src-tauri/gen/android/app/src/main/AndroidManifest.xml`. Find the `<application>` block and add the activity before `</application>`:

```xml
<activity
    android:name=".PlayerActivity"
    android:exported="false"
    android:configChanges="orientation|screenSize|keyboardHidden"
    android:screenOrientation="landscape"
    android:theme="@android:style/Theme.Black.NoTitleBar.Fullscreen" />
```

- [ ] **Step 4: Verify compilation**

```bash
cd src-tauri/gen/android
./gradlew assembleDebug 2>&1 | tail -10
```

Expected: `BUILD SUCCESSFUL`

- [ ] **Step 5: Commit**

```bash
git add src-tauri/gen/android/app/src/main/res/layout/activity_player.xml \
        src-tauri/gen/android/app/src/main/java/dev/fredol/open_tv/PlayerActivity.kt \
        src-tauri/gen/android/app/src/main/AndroidManifest.xml
git commit -m "feat: add ExoPlayer PlayerActivity for fullscreen stream playback"
```

---

## Task 6: Create ExoPlayerPlugin and register it

**Files:**
- Create: `src-tauri/gen/android/app/src/main/java/dev/fredol/open_tv/ExoPlayerPlugin.kt`
- Modify: `src-tauri/gen/android/app/src/main/java/dev/fredol/open_tv/MainActivity.kt`

- [ ] **Step 1: Create ExoPlayerPlugin.kt**

Create `src-tauri/gen/android/app/src/main/java/dev/fredol/open_tv/ExoPlayerPlugin.kt`:

```kotlin
package dev.fredol.open_tv

import android.app.Activity
import android.content.Intent
import app.tauri.annotation.Command
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.Plugin

@TauriPlugin(name = "exoplayer")
class ExoPlayerPlugin(private val activity: Activity) : Plugin(activity) {

    @Command
    fun play_tv(invoke: Invoke) {
        val url = invoke.getString("url")
        if (url.isNullOrBlank()) {
            invoke.reject("url is required")
            return
        }

        val headers = HashMap<String, String>()
        invoke.getObject("headers")?.let { obj ->
            obj.keys().forEach { key ->
                obj.getString(key)?.let { value -> headers[key] = value }
            }
        }

        val intent = Intent(activity, PlayerActivity::class.java).apply {
            putExtra("url", url)
            putExtra("headers", headers)
        }
        activity.startActivity(intent)
        invoke.resolve()
    }

    @Command
    fun stop_tv(invoke: Invoke) {
        // PlayerActivity manages its own lifecycle; resolve immediately
        invoke.resolve()
    }
}
```

- [ ] **Step 2: Register the plugin in MainActivity.kt**

Open `src-tauri/gen/android/app/src/main/java/dev/fredol/open_tv/MainActivity.kt`. Add `registerPlugin` BEFORE the `super.onCreate()` call:

```kotlin
class MainActivity : TauriActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        registerPlugin(ExoPlayerPlugin::class.java)
        super.onCreate(savedInstanceState)
    }
}
```

- [ ] **Step 3: Verify build**

```bash
cd src-tauri/gen/android
./gradlew assembleDebug 2>&1 | tail -10
```

Expected: `BUILD SUCCESSFUL`

- [ ] **Step 4: Commit**

```bash
git add src-tauri/gen/android/app/src/main/java/dev/fredol/open_tv/ExoPlayerPlugin.kt \
        src-tauri/gen/android/app/src/main/java/dev/fredol/open_tv/MainActivity.kt
git commit -m "feat: add ExoPlayerPlugin Tauri command bridge"
```

---

## Task 7: Scaffold TV Angular module + platform redirect

**Files:**
- Create: `src/app/tv/tv.module.ts`
- Create: `src/app/tv/tv-routing.module.ts`
- Create: `src/app/tv/tv-home/tv-home.component.ts` (stub)
- Create: `src/app/tv/tv-home/tv-home.component.html` (stub)
- Create: `src/app/tv/tv-home/tv-home.component.css` (stub)
- Create: `src/app/tv/tv-setup/tv-setup.component.ts` (stub)
- Create: `src/app/tv/tv-setup/tv-setup.component.html` (stub)
- Create: `src/app/tv/tv-setup/tv-setup.component.css` (stub)
- Create: `src/app/tv/tv-settings/tv-settings.component.ts` (stub)
- Create: `src/app/tv/tv-settings/tv-settings.component.html` (stub)
- Create: `src/app/tv/tv-settings/tv-settings.component.css` (stub)
- Modify: `src/app/app-routing.module.ts`
- Modify: `src/app/app.component.ts`

- [ ] **Step 1: Create tv-routing.module.ts**

```typescript
// src/app/tv/tv-routing.module.ts
import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { TvHomeComponent } from './tv-home/tv-home.component';
import { TvSetupComponent } from './tv-setup/tv-setup.component';
import { TvSettingsComponent } from './tv-settings/tv-settings.component';

const routes: Routes = [
  { path: '', component: TvHomeComponent },
  { path: 'setup', component: TvSetupComponent },
  { path: 'settings', component: TvSettingsComponent },
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule],
})
export class TvRoutingModule {}
```

- [ ] **Step 2: Create stub components**

Create each file as listed. Use these stubs (same pattern for each, adjusting selector/class name):

`src/app/tv/tv-home/tv-home.component.ts`:
```typescript
import { Component } from '@angular/core';
@Component({ selector: 'app-tv-home', templateUrl: './tv-home.component.html', styleUrl: './tv-home.component.css' })
export class TvHomeComponent {}
```

`src/app/tv/tv-home/tv-home.component.html`:
```html
<p>TV Home</p>
```

`src/app/tv/tv-home/tv-home.component.css`: (empty file)

Repeat for `tv-setup` (selector `app-tv-setup`) and `tv-settings` (selector `app-tv-settings`).

- [ ] **Step 3: Create tv.module.ts**

```typescript
// src/app/tv/tv.module.ts
import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TvRoutingModule } from './tv-routing.module';
import { TvHomeComponent } from './tv-home/tv-home.component';
import { TvChannelTileComponent } from './tv-home/tv-channel-tile/tv-channel-tile.component';
import { TvSetupComponent } from './tv-setup/tv-setup.component';
import { TvSettingsComponent } from './tv-settings/tv-settings.component';

@NgModule({
  declarations: [
    TvHomeComponent,
    TvChannelTileComponent,
    TvSetupComponent,
    TvSettingsComponent,
  ],
  imports: [CommonModule, FormsModule, TvRoutingModule],
})
export class TvModule {}
```

> Note: `TvChannelTileComponent` will be created in Task 8. For now the module will fail to compile until Task 8 is done — that's fine, stub it with an empty file at `src/app/tv/tv-home/tv-channel-tile/tv-channel-tile.component.ts` with `export class TvChannelTileComponent {}`.

- [ ] **Step 4: Add lazy route and platform redirect to app-routing.module.ts**

Open `src/app/app-routing.module.ts`. Add the `/tv` lazy route:

```typescript
import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { SetupComponent } from './setup/setup.component';
import { HomeComponent } from './home/home.component';
import { SettingsComponent } from './settings/settings.component';

const routes: Routes = [
  { path: '', component: HomeComponent },
  { path: 'setup', component: SetupComponent },
  { path: 'settings', component: SettingsComponent },
  {
    path: 'tv',
    loadChildren: () => import('./tv/tv.module').then((m) => m.TvModule),
  },
];

@NgModule({
  imports: [RouterModule.forRoot(routes)],
  exports: [RouterModule],
})
export class AppRoutingModule {}
```

- [ ] **Step 5: Add platform detection to AppComponent**

Open `src/app/app.component.ts`. Add `ngOnInit` with the Android redirect:

```typescript
import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { invoke } from '@tauri-apps/api/core';

@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  styleUrl: './app.component.css',
})
export class AppComponent implements OnInit {
  constructor(private router: Router) {}

  async ngOnInit() {
    const isAndroid = await invoke<boolean>('is_android');
    if (isAndroid) {
      await this.router.navigate(['/tv']);
    }
  }
}
```

- [ ] **Step 6: Verify the web build compiles**

```bash
pnpm start
```

Open http://localhost:4200 — desktop home should still appear. Navigate to http://localhost:4200/tv — should show "TV Home".

- [ ] **Step 7: Commit**

```bash
git add src/app/tv/ src/app/app-routing.module.ts src/app/app.component.ts
git commit -m "feat: scaffold TV Angular module with lazy routing and platform redirect"
```

---

## Task 8: tv-channel-tile component

**Files:**
- Create: `src/app/tv/tv-home/tv-channel-tile/tv-channel-tile.component.ts`
- Create: `src/app/tv/tv-home/tv-channel-tile/tv-channel-tile.component.html`
- Create: `src/app/tv/tv-home/tv-channel-tile/tv-channel-tile.component.css`
- Create: `src/app/tv/tv-home/tv-channel-tile/tv-channel-tile.component.spec.ts`

- [ ] **Step 1: Write the failing test**

Create `src/app/tv/tv-home/tv-channel-tile/tv-channel-tile.component.spec.ts`:

```typescript
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TvChannelTileComponent } from './tv-channel-tile.component';
import { Channel } from '../../../../models/channel';

describe('TvChannelTileComponent', () => {
  let fixture: ComponentFixture<TvChannelTileComponent>;
  let component: TvChannelTileComponent;

  const channel: Channel = { id: 1, name: 'CNN', image: 'http://example.com/cnn.png', url: 'http://stream.example.com/cnn', favorite: false };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [TvChannelTileComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(TvChannelTileComponent);
    component = fixture.componentInstance;
    component.channel = channel;
    fixture.detectChanges();
  });

  it('renders channel name', () => {
    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toContain('CNN');
  });

  it('emits selected event on Enter key', () => {
    let emitted: Channel | undefined;
    component.selected.subscribe((c) => (emitted = c));
    const event = new KeyboardEvent('keydown', { key: 'Enter' });
    fixture.nativeElement.querySelector('.tv-tile').dispatchEvent(event);
    expect(emitted).toEqual(channel);
  });

  it('emits favoriteToggled event on ContextMenu key', () => {
    let emitted: Channel | undefined;
    component.favoriteToggled.subscribe((c) => (emitted = c));
    const event = new KeyboardEvent('keydown', { key: 'ContextMenu' });
    fixture.nativeElement.querySelector('.tv-tile').dispatchEvent(event);
    expect(emitted).toEqual(channel);
  });

  it('shows star when channel is a favorite', () => {
    component.channel = { ...channel, favorite: true };
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.tv-tile-favorite')).toBeTruthy();
  });
});
```

- [ ] **Step 2: Run test — expect FAIL**

```bash
pnpm test --include=src/app/tv/tv-home/tv-channel-tile/tv-channel-tile.component.spec.ts
```

Expected: compilation error (component not implemented yet).

- [ ] **Step 3: Implement tv-channel-tile.component.ts**

```typescript
// src/app/tv/tv-home/tv-channel-tile/tv-channel-tile.component.ts
import { Component, EventEmitter, HostListener, Input, Output } from '@angular/core';
import { Channel } from '../../../../models/channel';

@Component({
  selector: 'app-tv-channel-tile',
  templateUrl: './tv-channel-tile.component.html',
  styleUrl: './tv-channel-tile.component.css',
})
export class TvChannelTileComponent {
  @Input() channel!: Channel;
  @Input() tileId!: string;
  @Output() selected = new EventEmitter<Channel>();
  @Output() favoriteToggled = new EventEmitter<Channel>();

  @HostListener('keydown', ['$event'])
  onKey(event: KeyboardEvent) {
    if (event.key === 'Enter') {
      event.preventDefault();
      this.selected.emit(this.channel);
    } else if (event.key === 'ContextMenu' || event.key === 'Menu') {
      event.preventDefault();
      this.favoriteToggled.emit(this.channel);
    }
  }
}
```

- [ ] **Step 4: Implement tv-channel-tile.component.html**

```html
<!-- src/app/tv/tv-home/tv-channel-tile/tv-channel-tile.component.html -->
<div class="tv-tile" [id]="tileId" tabindex="0">
  <div class="tv-tile-logo">
    <img *ngIf="channel.image" [src]="channel.image" [alt]="channel.name" (error)="img.style.display='none'" #img />
    <span *ngIf="!channel.image" class="tv-tile-fallback">📺</span>
  </div>
  <div class="tv-tile-name">{{ channel.name }}</div>
  <span *ngIf="channel.favorite" class="tv-tile-favorite">★</span>
</div>
```

- [ ] **Step 5: Implement tv-channel-tile.component.css**

```css
/* src/app/tv/tv-home/tv-channel-tile/tv-channel-tile.component.css */
:host { display: block; }

.tv-tile {
  position: relative;
  background: #1a1a2e;
  border-radius: 10px;
  overflow: hidden;
  border: 3px solid transparent;
  cursor: pointer;
  outline: none;
  transition: border-color 0.1s;
}

.tv-tile:focus {
  border-color: #4fc3f7;
  box-shadow: 0 0 20px #4fc3f755;
}

.tv-tile-logo {
  width: 100%;
  aspect-ratio: 16 / 9;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #12122a;
  overflow: hidden;
}

.tv-tile-logo img {
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.tv-tile-fallback {
  font-size: 3rem;
}

.tv-tile-name {
  padding: 0.5rem 0.75rem;
  font-size: 1rem;
  color: #e0e0e0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  text-align: center;
}

.tv-tile-favorite {
  position: absolute;
  top: 6px;
  right: 8px;
  color: #fdd835;
  font-size: 1.2rem;
}
```

- [ ] **Step 6: Run tests — expect PASS**

```bash
pnpm test --include=src/app/tv/tv-home/tv-channel-tile/tv-channel-tile.component.spec.ts
```

Expected: 4 specs pass.

- [ ] **Step 7: Commit**

```bash
git add src/app/tv/tv-home/tv-channel-tile/
git commit -m "feat: add TvChannelTile component with D-pad key events"
```

---

## Task 9: tv-home — nav bar and D-pad nav-to-grid

**Files:**
- Modify: `src/app/tv/tv-home/tv-home.component.ts`
- Modify: `src/app/tv/tv-home/tv-home.component.html`
- Modify: `src/app/tv/tv-home/tv-home.component.css`

This task implements the nav bar and the D-pad skeleton (nav bar only). Channel grid is wired in Task 10.

- [ ] **Step 1: Implement tv-home.component.ts (nav + skeleton)**

```typescript
// src/app/tv/tv-home/tv-home.component.ts
import { Component, HostListener, OnDestroy, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { invoke } from '@tauri-apps/api/core';
import { Subscription } from 'rxjs';
import { Channel } from '../../models/channel';
import { Filters } from '../../models/filters';
import { MediaType } from '../../models/mediaType';
import { Source } from '../../models/source';
import { ViewMode } from '../../models/viewMode';
import { ErrorService } from '../../error.service';
import { MemoryService } from '../../memory.service';

const COLS = 6;

interface NavItem {
  label: string;
  action: () => void;
}

@Component({
  selector: 'app-tv-home',
  templateUrl: './tv-home.component.html',
  styleUrl: './tv-home.component.css',
})
export class TvHomeComponent implements OnInit, OnDestroy {
  channels: Channel[] = [];
  loading = false;
  focusArea: 'nav' | 'grid' = 'grid';
  navFocus = 0;
  gridFocus = 0;
  showSearch = false;
  searchQuery = '';
  filters: Filters = {
    source_ids: [],
    view_type: ViewMode.All,
    media_types: [MediaType.livestream, MediaType.movie, MediaType.serie],
    page: 1,
    use_keywords: false,
  };

  navItems: NavItem[] = [
    { label: 'All',        action: () => this.setViewMode(ViewMode.All) },
    { label: 'Favorites',  action: () => this.setViewMode(ViewMode.Favorites) },
    { label: 'Categories', action: () => this.setViewMode(ViewMode.Categories) },
    { label: 'Search',     action: () => this.toggleSearch() },
    { label: '⚙',          action: () => this.router.navigate(['/tv/settings']) },
  ];

  private subscriptions: Subscription[] = [];

  constructor(
    private router: Router,
    private error: ErrorService,
    public memory: MemoryService,
  ) {}

  async ngOnInit() {
    await this.loadSources();
  }

  async loadSources() {
    try {
      const sources = await invoke<Source[]>('get_enabled_sources');
      this.filters.source_ids = sources.map((s) => s.id!);
      if (sources.length === 0) {
        this.router.navigate(['/tv/setup']);
        return;
      }
      await this.loadChannels();
    } catch (e) {
      this.error.handleError(e, 'Failed to load sources');
    }
  }

  async loadChannels() {
    this.loading = true;
    try {
      this.channels = await invoke<Channel[]>('search', { filters: this.filters });
    } catch (e) {
      this.error.handleError(e, 'Failed to load channels');
    }
    this.loading = false;
    if (this.channels.length > 0) {
      setTimeout(() => this.focusGridTile(), 50);
    }
  }

  async setViewMode(mode: ViewMode) {
    this.filters.view_type = mode;
    this.filters.page = 1;
    this.filters.query = undefined;
    this.searchQuery = '';
    this.showSearch = false;
    await this.loadChannels();
    this.focusArea = 'grid';
    this.gridFocus = 0;
    setTimeout(() => this.focusGridTile(), 50);
  }

  toggleSearch() {
    this.showSearch = !this.showSearch;
    if (this.showSearch) {
      setTimeout(() => (document.getElementById('tv-search') as HTMLInputElement)?.focus(), 50);
    }
  }

  async onSearchInput(query: string) {
    this.filters.query = query || undefined;
    this.filters.page = 1;
    await this.loadChannels();
  }

  async playChannel(channel: Channel) {
    try {
      await invoke('plugin:exoplayer|play_tv', { url: channel.url, headers: {} });
      await invoke('add_last_watched', { id: channel.id });
    } catch (e) {
      this.error.handleError(e, 'Failed to play channel');
    }
  }

  async toggleFavorite(channel: Channel) {
    try {
      if (channel.favorite) {
        await invoke('unfavorite_channel', { channel_id: channel.id });
        channel.favorite = false;
      } else {
        await invoke('favorite_channel', { channel_id: channel.id });
        channel.favorite = true;
      }
    } catch (e) {
      this.error.handleError(e, 'Failed to update favorite');
    }
  }

  @HostListener('window:keydown', ['$event'])
  onKeyDown(event: KeyboardEvent) {
    const tag = (document.activeElement as HTMLElement)?.tagName?.toLowerCase();
    if (tag === 'input') return;

    if (this.focusArea === 'nav') {
      this.handleNavKey(event);
    } else {
      this.handleGridKey(event);
    }
  }

  handleNavKey(event: KeyboardEvent) {
    event.preventDefault();
    switch (event.key) {
      case 'ArrowLeft':
        this.navFocus = Math.max(0, this.navFocus - 1);
        this.focusNavItem();
        break;
      case 'ArrowRight':
        this.navFocus = Math.min(this.navItems.length - 1, this.navFocus + 1);
        this.focusNavItem();
        break;
      case 'ArrowDown':
        this.focusArea = 'grid';
        this.focusGridTile();
        break;
      case 'Enter':
        this.navItems[this.navFocus].action();
        break;
      case 'Escape':
      case 'BrowserBack':
        this.focusArea = 'grid';
        this.focusGridTile();
        break;
    }
  }

  handleGridKey(event: KeyboardEvent) {
    if (this.channels.length === 0) return;
    switch (event.key) {
      case 'ArrowLeft':
        event.preventDefault();
        if (this.gridFocus > 0) { this.gridFocus--; this.focusGridTile(); }
        break;
      case 'ArrowRight':
        event.preventDefault();
        if (this.gridFocus < this.channels.length - 1) { this.gridFocus++; this.focusGridTile(); }
        break;
      case 'ArrowUp':
        event.preventDefault();
        if (this.gridFocus < COLS) {
          this.focusArea = 'nav';
          this.focusNavItem();
        } else {
          this.gridFocus -= COLS;
          this.focusGridTile();
        }
        break;
      case 'ArrowDown':
        event.preventDefault();
        if (this.gridFocus + COLS < this.channels.length) { this.gridFocus += COLS; this.focusGridTile(); }
        break;
    }
  }

  focusNavItem() {
    document.getElementById(`tv-nav-${this.navFocus}`)?.focus();
  }

  focusGridTile() {
    document.getElementById(`tv-tile-${this.gridFocus}`)?.focus();
  }

  ngOnDestroy() {
    this.subscriptions.forEach((s) => s.unsubscribe());
  }
}
```

- [ ] **Step 2: Implement tv-home.component.html**

```html
<!-- src/app/tv/tv-home/tv-home.component.html -->
<div class="tv-root">
  <nav class="tv-nav">
    <button
      *ngFor="let item of navItems; let i = index"
      [id]="'tv-nav-' + i"
      class="tv-nav-item"
      (focus)="focusArea = 'nav'; navFocus = i"
      (click)="item.action()"
    >{{ item.label }}</button>
  </nav>

  <div *ngIf="showSearch" class="tv-search-bar">
    <input
      id="tv-search"
      type="search"
      placeholder="Search channels..."
      [(ngModel)]="searchQuery"
      (ngModelChange)="onSearchInput($event)"
    />
  </div>

  <div *ngIf="loading" class="tv-loading">Loading…</div>

  <div class="tv-grid" *ngIf="!loading">
    <app-tv-channel-tile
      *ngFor="let ch of channels; let i = index"
      [channel]="ch"
      [tileId]="'tv-tile-' + i"
      (focus)="focusArea = 'grid'; gridFocus = i"
      (selected)="playChannel($event)"
      (favoriteToggled)="toggleFavorite($event)"
    ></app-tv-channel-tile>

    <div *ngIf="channels.length === 0" class="tv-empty">
      No channels found. Add a source in Settings.
    </div>
  </div>
</div>
```

- [ ] **Step 3: Implement tv-home.component.css**

```css
/* src/app/tv/tv-home/tv-home.component.css */
* { box-sizing: border-box; }

.tv-root {
  display: flex;
  flex-direction: column;
  height: 100vh;
  background: #0a0a1a;
  color: #e0e0e0;
  font-family: sans-serif;
  overflow: hidden;
}

.tv-nav {
  display: flex;
  gap: 0.5rem;
  padding: 1rem 2rem;
  background: #12122a;
  border-bottom: 2px solid #1e1e3f;
  flex-shrink: 0;
}

.tv-nav-item {
  background: transparent;
  border: 2px solid transparent;
  border-radius: 6px;
  color: #b0b0d0;
  font-size: 1.4rem;
  padding: 0.5rem 1.5rem;
  cursor: pointer;
  outline: none;
  transition: all 0.1s;
}

.tv-nav-item:focus {
  border-color: #4fc3f7;
  color: #ffffff;
  background: #1e1e3f;
}

.tv-search-bar {
  padding: 0.75rem 2rem;
  background: #12122a;
}

.tv-search-bar input {
  width: 100%;
  max-width: 500px;
  background: #1a1a2e;
  border: 2px solid #333366;
  border-radius: 6px;
  color: #e0e0e0;
  font-size: 1.2rem;
  padding: 0.5rem 1rem;
  outline: none;
}

.tv-search-bar input:focus {
  border-color: #4fc3f7;
}

.tv-loading {
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 1;
  font-size: 1.5rem;
  color: #666;
}

.tv-grid {
  display: grid;
  grid-template-columns: repeat(6, 1fr);
  gap: 1rem;
  padding: 1.5rem 2rem;
  overflow-y: auto;
  flex: 1;
}

.tv-empty {
  grid-column: 1 / -1;
  text-align: center;
  padding: 3rem;
  color: #666;
  font-size: 1.2rem;
}
```

- [ ] **Step 4: Verify desktop build renders TV route**

```bash
pnpm start
```

Navigate to http://localhost:4200/tv — you should see the nav bar and an empty grid (no sources).

- [ ] **Step 5: Commit**

```bash
git add src/app/tv/tv-home/
git commit -m "feat: implement TV home with nav bar, channel grid, and D-pad navigation"
```

---

## Task 10: tv-setup component — add M3U/Xtream source

**Files:**
- Modify: `src/app/tv/tv-setup/tv-setup.component.ts`
- Modify: `src/app/tv/tv-setup/tv-setup.component.html`
- Modify: `src/app/tv/tv-setup/tv-setup.component.css`
- Create: `src/app/tv/tv-setup/tv-setup.component.spec.ts`

- [ ] **Step 1: Write the failing test**

Create `src/app/tv/tv-setup/tv-setup.component.spec.ts`:

```typescript
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { RouterTestingModule } from '@angular/router/testing';
import { TvSetupComponent } from './tv-setup.component';

describe('TvSetupComponent', () => {
  let fixture: ComponentFixture<TvSetupComponent>;
  let component: TvSetupComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [TvSetupComponent],
      imports: [FormsModule, RouterTestingModule],
    }).compileComponents();
    fixture = TestBed.createComponent(TvSetupComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('starts with M3U type selected', () => {
    expect(component.sourceType).toBe('m3u');
  });

  it('switches to Xtream type', () => {
    component.sourceType = 'xtream';
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.tv-setup-xtream')).toBeTruthy();
  });

  it('disables submit when name is empty', () => {
    component.name = '';
    component.url = 'http://example.com/list.m3u';
    fixture.detectChanges();
    const btn: HTMLButtonElement = fixture.nativeElement.querySelector('button[type="submit"]');
    expect(btn.disabled).toBeTrue();
  });
});
```

- [ ] **Step 2: Run test — expect FAIL**

```bash
pnpm test --include=src/app/tv/tv-setup/tv-setup.component.spec.ts
```

Expected: compilation error.

- [ ] **Step 3: Implement tv-setup.component.ts**

```typescript
// src/app/tv/tv-setup/tv-setup.component.ts
import { Component } from '@angular/core';
import { Router } from '@angular/router';
import { invoke } from '@tauri-apps/api/core';
import { Source } from '../../models/source';
import { SourceType } from '../../models/sourceType';
import { ErrorService } from '../../error.service';

@Component({
  selector: 'app-tv-setup',
  templateUrl: './tv-setup.component.html',
  styleUrl: './tv-setup.component.css',
})
export class TvSetupComponent {
  sourceType: 'm3u' | 'xtream' = 'm3u';
  name = '';
  url = '';
  username = '';
  password = '';
  loading = false;

  constructor(private router: Router, private error: ErrorService) {}

  get isValid(): boolean {
    if (!this.name.trim()) return false;
    if (this.sourceType === 'm3u') return !!this.url.trim();
    return !!(this.url.trim() && this.username.trim() && this.password.trim());
  }

  async submit() {
    if (!this.isValid || this.loading) return;
    this.loading = true;
    try {
      const source: Source = {
        name: this.name.trim(),
        url: this.url.trim(),
        username: this.username.trim() || undefined,
        password: this.password.trim() || undefined,
        source_type: this.sourceType === 'm3u' ? SourceType.M3ULink : SourceType.Xtream,
        enabled: true,
      };
      if (this.sourceType === 'm3u') {
        await invoke('get_m3u8_from_link', { source });
      } else {
        await invoke('get_xtream', { source });
      }
      await this.router.navigate(['/tv']);
    } catch (e) {
      this.error.handleError(e, 'Failed to add source');
    }
    this.loading = false;
  }

  cancel() {
    this.router.navigate(['/tv']);
  }
}
```

- [ ] **Step 4: Implement tv-setup.component.html**

```html
<!-- src/app/tv/tv-setup/tv-setup.component.html -->
<div class="tv-setup">
  <h1>Add Source</h1>

  <div class="tv-setup-type">
    <button [class.active]="sourceType === 'm3u'" (click)="sourceType = 'm3u'">M3U URL</button>
    <button [class.active]="sourceType === 'xtream'" (click)="sourceType = 'xtream'">Xtream</button>
  </div>

  <form (ngSubmit)="submit()">
    <label>Name
      <input type="text" [(ngModel)]="name" name="name" placeholder="My IPTV" required />
    </label>

    <label>URL / Server
      <input type="url" [(ngModel)]="url" name="url" placeholder="http://..." required />
    </label>

    <ng-container *ngIf="sourceType === 'xtream'" class="tv-setup-xtream">
      <label>Username
        <input type="text" [(ngModel)]="username" name="username" required />
      </label>
      <label>Password
        <input type="password" [(ngModel)]="password" name="password" required />
      </label>
    </ng-container>

    <div class="tv-setup-actions">
      <button type="button" (click)="cancel()">Cancel</button>
      <button type="submit" [disabled]="!isValid || loading">
        {{ loading ? 'Adding…' : 'Add Source' }}
      </button>
    </div>
  </form>
</div>
```

- [ ] **Step 5: Implement tv-setup.component.css**

```css
/* src/app/tv/tv-setup/tv-setup.component.css */
.tv-setup {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 100vh;
  background: #0a0a1a;
  color: #e0e0e0;
  font-family: sans-serif;
  padding: 2rem;
}

h1 { font-size: 2rem; margin-bottom: 2rem; }

.tv-setup-type {
  display: flex;
  gap: 1rem;
  margin-bottom: 2rem;
}

form {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
  width: 100%;
  max-width: 600px;
}

label {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  font-size: 1.1rem;
  color: #aaa;
}

input {
  background: #1a1a2e;
  border: 2px solid #333366;
  border-radius: 6px;
  color: #e0e0e0;
  font-size: 1.2rem;
  padding: 0.6rem 1rem;
  outline: none;
}

input:focus { border-color: #4fc3f7; }

button {
  background: #1a1a2e;
  border: 2px solid #333366;
  border-radius: 6px;
  color: #e0e0e0;
  font-size: 1.2rem;
  padding: 0.6rem 1.5rem;
  cursor: pointer;
  outline: none;
}

button.active, button:focus { border-color: #4fc3f7; color: #fff; }
button[disabled] { opacity: 0.4; cursor: default; }

.tv-setup-actions {
  display: flex;
  gap: 1rem;
  justify-content: flex-end;
  margin-top: 1rem;
}
```

- [ ] **Step 6: Run tests — expect PASS**

```bash
pnpm test --include=src/app/tv/tv-setup/tv-setup.component.spec.ts
```

Expected: 3 specs pass.

- [ ] **Step 7: Commit**

```bash
git add src/app/tv/tv-setup/
git commit -m "feat: implement TV setup component for adding M3U/Xtream sources"
```

---

## Task 11: tv-settings component — manage sources

**Files:**
- Modify: `src/app/tv/tv-settings/tv-settings.component.ts`
- Modify: `src/app/tv/tv-settings/tv-settings.component.html`
- Modify: `src/app/tv/tv-settings/tv-settings.component.css`
- Create: `src/app/tv/tv-settings/tv-settings.component.spec.ts`

- [ ] **Step 1: Write the failing test**

Create `src/app/tv/tv-settings/tv-settings.component.spec.ts`:

```typescript
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { TvSettingsComponent } from './tv-settings.component';

describe('TvSettingsComponent', () => {
  let fixture: ComponentFixture<TvSettingsComponent>;
  let component: TvSettingsComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [TvSettingsComponent],
      imports: [RouterTestingModule],
    }).compileComponents();
    fixture = TestBed.createComponent(TvSettingsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('creates the component', () => {
    expect(component).toBeTruthy();
  });

  it('shows empty message when no sources', () => {
    component.sources = [];
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toContain('No sources');
  });
});
```

- [ ] **Step 2: Run test — expect FAIL**

```bash
pnpm test --include=src/app/tv/tv-settings/tv-settings.component.spec.ts
```

Expected: compilation error.

- [ ] **Step 3: Implement tv-settings.component.ts**

```typescript
// src/app/tv/tv-settings/tv-settings.component.ts
import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { invoke } from '@tauri-apps/api/core';
import { Source } from '../../models/source';
import { ErrorService } from '../../error.service';

@Component({
  selector: 'app-tv-settings',
  templateUrl: './tv-settings.component.html',
  styleUrl: './tv-settings.component.css',
})
export class TvSettingsComponent implements OnInit {
  sources: Source[] = [];

  constructor(private router: Router, private error: ErrorService) {}

  async ngOnInit() {
    await this.loadSources();
  }

  async loadSources() {
    try {
      this.sources = await invoke<Source[]>('get_sources');
    } catch (e) {
      this.error.handleError(e, 'Failed to load sources');
    }
  }

  async toggleSource(source: Source) {
    try {
      await invoke('toggle_source', { value: !source.enabled, source_id: source.id });
      source.enabled = !source.enabled;
    } catch (e) {
      this.error.handleError(e, 'Failed to toggle source');
    }
  }

  async deleteSource(source: Source) {
    try {
      await invoke('delete_source', { id: source.id });
      this.sources = this.sources.filter((s) => s.id !== source.id);
    } catch (e) {
      this.error.handleError(e, 'Failed to delete source');
    }
  }

  addSource() {
    this.router.navigate(['/tv/setup']);
  }

  back() {
    this.router.navigate(['/tv']);
  }
}
```

- [ ] **Step 4: Implement tv-settings.component.html**

```html
<!-- src/app/tv/tv-settings/tv-settings.component.html -->
<div class="tv-settings">
  <div class="tv-settings-header">
    <button (click)="back()">← Back</button>
    <h1>Settings</h1>
    <button (click)="addSource()">+ Add Source</button>
  </div>

  <p *ngIf="sources.length === 0" class="tv-empty">No sources added yet.</p>

  <ul class="tv-source-list">
    <li *ngFor="let s of sources" class="tv-source-item">
      <div class="tv-source-info">
        <span class="tv-source-name">{{ s.name }}</span>
        <span class="tv-source-type">{{ s.source_type === 2 ? 'Xtream' : 'M3U' }}</span>
      </div>
      <div class="tv-source-actions">
        <button (click)="toggleSource(s)">{{ s.enabled ? 'Disable' : 'Enable' }}</button>
        <button class="danger" (click)="deleteSource(s)">Delete</button>
      </div>
    </li>
  </ul>
</div>
```

- [ ] **Step 5: Implement tv-settings.component.css**

```css
/* src/app/tv/tv-settings/tv-settings.component.css */
.tv-settings {
  display: flex;
  flex-direction: column;
  min-height: 100vh;
  background: #0a0a1a;
  color: #e0e0e0;
  font-family: sans-serif;
  padding: 2rem;
}

.tv-settings-header {
  display: flex;
  align-items: center;
  gap: 1.5rem;
  margin-bottom: 2rem;
}

h1 { font-size: 2rem; margin: 0; flex: 1; }

.tv-empty { color: #666; font-size: 1.2rem; }

.tv-source-list { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 1rem; }

.tv-source-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: #1a1a2e;
  border-radius: 8px;
  padding: 1rem 1.5rem;
}

.tv-source-info { display: flex; flex-direction: column; gap: 0.25rem; }
.tv-source-name { font-size: 1.2rem; }
.tv-source-type { font-size: 0.9rem; color: #888; }

.tv-source-actions { display: flex; gap: 0.75rem; }

button {
  background: #1a1a2e;
  border: 2px solid #333366;
  border-radius: 6px;
  color: #e0e0e0;
  font-size: 1rem;
  padding: 0.5rem 1.25rem;
  cursor: pointer;
  outline: none;
}

button:focus { border-color: #4fc3f7; }
button.danger { border-color: #b71c1c; color: #ef9a9a; }
button.danger:focus { border-color: #ef5350; }
```

- [ ] **Step 6: Run tests — expect PASS**

```bash
pnpm test --include=src/app/tv/tv-settings/tv-settings.component.spec.ts
```

Expected: 2 specs pass.

- [ ] **Step 7: Commit**

```bash
git add src/app/tv/tv-settings/
git commit -m "feat: implement TV settings for source management"
```

---

## Task 12: Build debug APK and sideload to Android TV device

**Files:** none (build + deploy)

- [ ] **Step 1: Connect Android TV device or start emulator**

Enable developer mode on your Android TV: Settings → Device Preferences → About → Build (click 7 times). Then enable USB debugging.

Verify the device is visible:
```bash
adb devices
```
Expected: your device listed as `device` (not `unauthorized`).

- [ ] **Step 2: Build debug APK**

```bash
pnpm tauri android build --debug 2>&1 | tail -20
```

Expected: `BUILD SUCCESSFUL`. APK location:
```
src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk
```

- [ ] **Step 3: Install on device**

```bash
adb install -r src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk
```

Expected: `Success`

- [ ] **Step 4: Launch and test**

```bash
adb shell am start -n dev.fredol.open_tv/.MainActivity
```

Check:
1. App launches → TV home shows nav bar + empty grid
2. Navigate with D-pad to Settings → "Add Source" → enters setup screen
3. Add an M3U URL source → returns to home → channels appear
4. D-pad to a channel → press OK → ExoPlayer launches fullscreen
5. Press Back on remote → returns to channel grid
6. Press Menu on a channel → favorite star appears
7. D-pad up from grid → nav bar focused
8. Select "Favorites" → only favorited channels shown

- [ ] **Step 5: Check logcat for errors**

```bash
adb logcat -s "fredol" "tauri" "RustLog" 2>&1 | head -50
```

Fix any errors found before proceeding.

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "feat: complete Android TV port — core channel viewer with ExoPlayer"
```

---

## Key risks to verify during implementation

| Risk | When | Check |
|---|---|---|
| `tauri android init` fails | Task 1 | Ensure NDK version ≥ 25 and all env vars point to existing paths |
| ExoPlayer `@UnstableApi` lint errors | Task 5 | Add `@OptIn(UnstableApi::class)` or suppress in `build.gradle` with `lint { disable "UnsafeOptInUsageError" }` |
| Plugin name mismatch | Task 6 | `@TauriPlugin(name = "exoplayer")` in Kotlin must match `Builder::new("exoplayer")` in Rust |
| `registerPlugin` ordering | Task 6 | Must call `registerPlugin()` BEFORE `super.onCreate()` in MainActivity |
| WebView invisible on Android TV | Task 12 | Set `android:hardwareAccelerated="true"` on the `<application>` tag in AndroidManifest.xml if screen is blank |
| Channels load but ExoPlayer crashes | Task 12 | Check logcat for `MediaCodecVideoRenderer` errors; add `implementation "androidx.media3:media3-exoplayer-rtsp:1.3.1"` if RTSP streams are used |
