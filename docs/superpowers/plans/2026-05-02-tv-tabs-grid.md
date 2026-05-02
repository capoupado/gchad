# TV Home — Media Type Tabs & Grid View Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add Live/Movies/Series tabs to the TV home, replace the flat state machine with a navigation stack that handles 4-level series depth, and add an experimental 5-column grid toggle.

**Architecture:** The current `TvView` union + `savedCategoryFocus` is replaced by a `NavState[]` stack — navigate pushes a snapshot, back pops and restores. Three media-type tabs (Live/Movies/Series) filter the `search` command via `media_types`. Grid mode chunks `rows` into groups of 5 for virtual scroll, with D-pad navigation computed via flat index arithmetic.

**Tech Stack:** Angular 17, Tauri v2, CDK Virtual Scroll, Karma/Jasmine tests

---

## File Map

| File | Change |
|------|--------|
| `src/app/tv/tv-home/tv-home.component.ts` | Replace navigation state; add NavState, navStack, tab system, series flow, grid toggle, grid D-pad |
| `src/app/tv/tv-home/tv-home.component.html` | New nav items, active-tab class, grid toggle, breadcrumb, conditional list/grid viewports |
| `src/app/tv/tv-home/tv-home.component.css` | Add breadcrumb, grid toggle button, grid row/cell styles |
| `src/app/tv/tv-home/tv-home.component.spec.ts` | New file — unit tests for pure logic (gridRows, isItemCategory, showGridToggle, breadcrumb, toggleGrid, grid D-pad) |
| `src/app/tv/tv-home/tv-channel-tile/tv-channel-tile.component.ts` | Add `@Input() showFavorite = false` |
| `src/app/tv/tv-home/tv-channel-tile/tv-channel-tile.component.html` | Gate favorite star on `showFavorite` |
| `src/app/tv/tv-home/tv-channel-tile/tv-channel-tile.component.spec.ts` | Add test: star hidden when showFavorite=false |

No backend changes — `filters.media_types`, `filters.series_id`, and `filters.season` are already supported by the Rust `search` command.

---

## Task 1: Write failing spec for tv-home pure logic

**Files:**
- Create: `src/app/tv/tv-home/tv-home.component.spec.ts`

- [ ] **Step 1: Create the spec file**

```typescript
import { ComponentFixture, TestBed } from '@angular/core/testing';
import * as tauriCore from '@tauri-apps/api/core';
import { RouterTestingModule } from '@angular/router/testing';
import { ScrollingModule } from '@angular/cdk/scrolling';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { TvHomeComponent } from './tv-home.component';
import { ErrorService } from '../../error.service';
import { MemoryService } from '../../memory.service';
import { Channel } from '../../models/channel';
import { MediaType } from '../../models/mediaType';
import { ViewMode } from '../../models/viewMode';
import { Filters } from '../../models/filters';

describe('TvHomeComponent', () => {
  let component: TvHomeComponent;
  let fixture: ComponentFixture<TvHomeComponent>;

  beforeAll(() => {
    (tauriCore as any).invoke = jasmine.createSpy('invoke').and.returnValue(Promise.resolve([]));
  });

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RouterTestingModule, ScrollingModule],
      declarations: [TvHomeComponent],
      providers: [ErrorService, MemoryService],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
    fixture = TestBed.createComponent(TvHomeComponent);
    component = fixture.componentInstance;
    // Do not call detectChanges — avoids ngOnInit invoke calls
  });

  // --- gridRows ---

  describe('gridRows', () => {
    it('returns empty array when rows is empty', () => {
      component.rows = [];
      expect(component.gridRows).toEqual([]);
    });

    it('chunks rows into groups of 5', () => {
      component.rows = Array.from({ length: 13 }, (_, i) =>
        ({ id: i, name: `ch${i}` } as Channel)
      );
      const result = component.gridRows;
      expect(result.length).toBe(3);
      expect(result[0].length).toBe(5);
      expect(result[1].length).toBe(5);
      expect(result[2].length).toBe(3);
    });

    it('returns one row when rows.length <= 5', () => {
      component.rows = [{ id: 1 }, { id: 2 }] as Channel[];
      expect(component.gridRows.length).toBe(1);
      expect(component.gridRows[0].length).toBe(2);
    });
  });

  // --- isItemCategory ---

  describe('isItemCategory', () => {
    it('returns true for MediaType.group', () => {
      expect(component.isItemCategory({ media_type: MediaType.group } as Channel)).toBeTrue();
    });

    it('returns true for MediaType.serie', () => {
      expect(component.isItemCategory({ media_type: MediaType.serie } as Channel)).toBeTrue();
    });

    it('returns true for MediaType.season', () => {
      expect(component.isItemCategory({ media_type: MediaType.season } as Channel)).toBeTrue();
    });

    it('returns false for MediaType.livestream', () => {
      expect(component.isItemCategory({ media_type: MediaType.livestream } as Channel)).toBeFalse();
    });

    it('returns false for MediaType.movie', () => {
      expect(component.isItemCategory({ media_type: MediaType.movie } as Channel)).toBeFalse();
    });
  });

  // --- showGridToggle ---

  describe('showGridToggle', () => {
    it('is false at root level (navStack empty)', () => {
      component.navStack = [];
      component.activeNavIndex = 0; // Live tab
      expect(component.showGridToggle).toBeFalse();
    });

    it('is true when drilled into a category on Live tab', () => {
      component.activeNavIndex = 0; // Live tab
      component.navStack = [{
        filtersSnapshot: { ...component.filters, source_ids: [], media_types: [] },
        listFocus: 0,
        label: 'Sports',
      }];
      expect(component.showGridToggle).toBeTrue();
    });

    it('is false when on favorites tab even when drilled in', () => {
      component.activeNavIndex = 3; // favorites tab index
      component.navStack = [{
        filtersSnapshot: { ...component.filters, source_ids: [], media_types: [] },
        listFocus: 0,
        label: 'Sports',
      }];
      expect(component.showGridToggle).toBeFalse();
    });
  });

  // --- breadcrumb ---

  describe('breadcrumb', () => {
    it('returns empty string at root', () => {
      component.navStack = [];
      expect(component.breadcrumb).toBe('');
    });

    it('returns single label at depth 1', () => {
      component.navStack = [{
        filtersSnapshot: { ...component.filters, source_ids: [], media_types: [] },
        listFocus: 0,
        label: 'Drama',
      }];
      expect(component.breadcrumb).toBe('Drama');
    });

    it('joins labels with › at depth 2', () => {
      const snap: Filters = { ...component.filters, source_ids: [], media_types: [] };
      component.navStack = [
        { filtersSnapshot: snap, listFocus: 0, label: 'Drama' },
        { filtersSnapshot: snap, listFocus: 3, label: 'Breaking Bad' },
      ];
      expect(component.breadcrumb).toBe('Drama › Breaking Bad');
    });
  });

  // --- toggleGrid ---

  describe('toggleGrid', () => {
    it('sets gridMode to true and resets gridFocus', () => {
      component.gridMode = false;
      component.gridFocus = 7;
      component.toggleGrid();
      expect(component.gridMode).toBeTrue();
      expect(component.gridFocus).toBe(0);
    });

    it('toggles gridMode off on second call', () => {
      component.gridMode = true;
      component.toggleGrid();
      expect(component.gridMode).toBeFalse();
    });
  });
});
```

- [ ] **Step 2: Run spec to confirm it fails (TvHomeComponent not yet updated)**

```bash
pnpm test --include="**/tv-home.component.spec.ts"
```

Expected: compilation error or test failures — `navStack`, `gridRows`, `isItemCategory`, `showGridToggle`, `breadcrumb`, `toggleGrid`, `activeNavIndex` do not exist yet.

- [ ] **Step 3: Commit the spec**

```bash
git add src/app/tv/tv-home/tv-home.component.spec.ts
git commit -m "test: add failing spec for tv-home pure logic"
```

---

## Task 2: Add NavState interface and pure logic to tv-home.component.ts

**Files:**
- Modify: `src/app/tv/tv-home/tv-home.component.ts`

- [ ] **Step 1: Replace the file content**

Replace the entire file with this:

```typescript
import {
  Component,
  HostListener,
  OnDestroy,
  OnInit,
  ViewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import { invoke } from '@tauri-apps/api/core';
import { CdkVirtualScrollViewport } from '@angular/cdk/scrolling';
import { Channel } from '../../models/channel';
import { Filters } from '../../models/filters';
import { MediaType } from '../../models/mediaType';
import { Source } from '../../models/source';
import { ViewMode } from '../../models/viewMode';
import { ErrorService } from '../../error.service';
import { MemoryService } from '../../memory.service';

interface NavState {
  filtersSnapshot: Filters;
  listFocus: number;
  label: string;
}

interface NavItem {
  label: string;
  tab: 'live' | 'movies' | 'series' | 'favorites' | 'search' | 'settings';
  mediaTypes?: MediaType[];
}

const PAGE_SIZE = 36;
const ROW_HEIGHT = 88;
const GRID_ROW_HEIGHT = 110;
const GRID_COLS = 5;
const PRELOAD_THRESHOLD = 12;

@Component({
  selector: 'app-tv-home',
  templateUrl: './tv-home.component.html',
  styleUrl: './tv-home.component.css',
})
export class TvHomeComponent implements OnInit, OnDestroy {
  @ViewChild(CdkVirtualScrollViewport) viewport?: CdkVirtualScrollViewport;

  rows: Channel[] = [];
  loading = false;
  focusArea: 'nav' | 'list' = 'list';
  navFocus = 0;
  listFocus = 0;
  showSearch = false;
  searchQuery = '';
  navStack: NavState[] = [];
  activeNavIndex = 0;
  gridMode = false;
  gridFocus = 0;
  private reachedMax = false;
  private loadingMore = false;

  readonly ROW_HEIGHT = ROW_HEIGHT;
  readonly GRID_ROW_HEIGHT = GRID_ROW_HEIGHT;

  navItems: NavItem[] = [
    { label: 'Live',   tab: 'live',      mediaTypes: [MediaType.livestream] },
    { label: 'Movies', tab: 'movies',    mediaTypes: [MediaType.movie] },
    { label: 'Series', tab: 'series',    mediaTypes: [MediaType.serie] },
    { label: '★',      tab: 'favorites', mediaTypes: [MediaType.livestream, MediaType.movie, MediaType.serie] },
    { label: '🔍',     tab: 'search',    mediaTypes: [MediaType.livestream, MediaType.movie, MediaType.serie] },
    { label: '⚙',      tab: 'settings'  },
  ];

  filters: Filters = {
    source_ids: [],
    view_type: ViewMode.Categories,
    media_types: [MediaType.livestream],
    page: 1,
    use_keywords: false,
    sort: 0,
  };

  constructor(
    private router: Router,
    private error: ErrorService,
    public memory: MemoryService,
  ) {}

  async ngOnInit() {
    await this.loadSources();
  }

  // --- Pure getters / helpers ---

  get gridRows(): Channel[][] {
    const result: Channel[][] = [];
    for (let i = 0; i < this.rows.length; i += GRID_COLS) {
      result.push(this.rows.slice(i, i + GRID_COLS));
    }
    return result;
  }

  get breadcrumb(): string {
    return this.navStack.map(s => s.label).join(' › ');
  }

  get showGridToggle(): boolean {
    const tab = this.navItems[this.activeNavIndex].tab;
    return this.navStack.length > 0 && tab !== 'favorites' && tab !== 'search' && tab !== 'settings';
  }

  isItemCategory(item: Channel): boolean {
    return item.media_type === MediaType.group
        || item.media_type === MediaType.serie
        || item.media_type === MediaType.season;
  }

  toggleGrid() {
    this.gridMode = !this.gridMode;
    this.gridFocus = 0;
  }

  private cloneFilters(): Filters {
    return { ...this.filters, source_ids: [...this.filters.source_ids], media_types: [...this.filters.media_types] };
  }

  // --- Data loading ---

  async loadSources() {
    try {
      const sources = await invoke<Source[]>('get_enabled_sources');
      this.filters.source_ids = sources.map((s) => s.id!);
      if (sources.length === 0) {
        this.router.navigate(['/tv/setup'], { replaceUrl: true });
        return;
      }
      await this.loadRows();
    } catch (e) {
      this.error.handleError(e, 'Failed to load sources');
    }
  }

  async loadRows(resetFocus = true) {
    this.loading = true;
    this.reachedMax = false;
    this.filters.page = 1;
    try {
      const result = await invoke<Channel[]>('search', { filters: this.filters });
      this.rows = result;
      this.reachedMax = result.length < PAGE_SIZE;
      if (resetFocus) {
        this.listFocus = 0;
        this.gridFocus = 0;
        setTimeout(() => this.focusListRow(0), 50);
      }
    } catch (e) {
      this.error.handleError(e, 'Failed to load');
    }
    this.loading = false;
  }

  async loadMoreRows() {
    if (this.reachedMax || this.loadingMore) return;
    this.loadingMore = true;
    this.filters.page++;
    try {
      const more = await invoke<Channel[]>('search', { filters: this.filters });
      if (more.length > 0) {
        this.rows = [...this.rows, ...more];
        if (more.length < PAGE_SIZE) this.reachedMax = true;
      } else {
        this.reachedMax = true;
        this.filters.page--;
      }
    } catch (e) {
      this.filters.page--;
      this.error.handleError(e, 'Failed to load more');
    }
    this.loadingMore = false;
  }

  // --- Navigation ---

  async activateNav(item: NavItem, index: number) {
    if (item.tab === 'settings') {
      this.router.navigate(['/tv/settings']);
      return;
    }
    if (item.tab === 'search') {
      this.showSearch = !this.showSearch;
      if (this.showSearch) {
        setTimeout(() => (document.getElementById('tv-search') as HTMLInputElement)?.focus(), 50);
      }
      return;
    }
    this.navStack = [];
    this.gridMode = false;
    this.gridFocus = 0;
    this.showSearch = false;
    this.searchQuery = '';
    this.activeNavIndex = index;
    this.filters.group_id = undefined;
    this.filters.series_id = undefined;
    this.filters.season = undefined;
    this.filters.query = undefined;
    this.filters.media_types = item.mediaTypes ?? [MediaType.livestream, MediaType.movie, MediaType.serie];
    this.filters.view_type = item.tab === 'favorites' ? ViewMode.Favorites : ViewMode.Categories;
    await this.loadRows();
    this.focusArea = 'list';
  }

  async onSearchInput(query: string) {
    this.filters.query = query || undefined;
    this.filters.view_type = ViewMode.All;
    this.filters.group_id = undefined;
    await this.loadRows(false);
  }

  async onActivate(item: Channel) {
    if (item.media_type === MediaType.group) {
      this.navStack.push({ filtersSnapshot: this.cloneFilters(), listFocus: this.listFocus, label: item.name ?? '' });
      this.filters.group_id = item.id;
      this.filters.view_type = ViewMode.All;
      this.gridMode = false;
      this.gridFocus = 0;
      await this.loadRows();
      return;
    }
    if (item.media_type === MediaType.serie) {
      this.loading = true;
      try {
        await invoke('get_episodes', { channel: item });
      } catch (e) {
        this.error.handleError(e, 'Failed to load series');
        this.loading = false;
        return;
      }
      this.loading = false;
      this.navStack.push({ filtersSnapshot: this.cloneFilters(), listFocus: this.listFocus, label: item.name ?? '' });
      this.filters.series_id = item.stream_id;
      this.filters.view_type = ViewMode.All;
      this.gridMode = false;
      this.gridFocus = 0;
      await this.loadRows();
      return;
    }
    if (item.media_type === MediaType.season) {
      this.navStack.push({ filtersSnapshot: this.cloneFilters(), listFocus: this.listFocus, label: item.name ?? '' });
      this.filters.season = item.stream_id;
      this.gridMode = false;
      this.gridFocus = 0;
      await this.loadRows();
      return;
    }
    await this.playChannel(item);
  }

  async playChannel(channel: Channel) {
    try {
      await invoke('plugin:exoplayer|play_tv', { url: channel.url });
      await invoke('add_last_watched', { id: channel.id });
    } catch (e) {
      this.error.handleError(e, 'Failed to play channel');
    }
  }

  async toggleFavorite(channel: Channel) {
    if (!channel.id) return;
    try {
      if (channel.favorite) {
        await invoke('unfavorite_channel', { channelId: channel.id });
        channel.favorite = false;
        if (this.navItems[this.activeNavIndex].tab === 'favorites') {
          this.rows = this.rows.filter((r) => r.id !== channel.id);
          this.listFocus = Math.min(this.listFocus, Math.max(0, this.rows.length - 1));
        }
      } else {
        await invoke('favorite_channel', { channelId: channel.id });
        channel.favorite = true;
      }
    } catch (e) {
      this.error.handleError(e, 'Failed to update favorite');
    }
  }

  async goBack() {
    if (this.navStack.length === 0) return;
    const prev = this.navStack.pop()!;
    this.filters = { ...prev.filtersSnapshot, source_ids: [...prev.filtersSnapshot.source_ids], media_types: [...prev.filtersSnapshot.media_types] };
    await this.loadRows(false);
    this.listFocus = prev.listFocus;
    setTimeout(() => {
      this.viewport?.scrollToIndex(prev.listFocus, 'auto');
      this.focusListRow(prev.listFocus);
    }, 80);
  }

  trackById(_: number, item: Channel) {
    return item.id;
  }

  focusNavItem() {
    document.getElementById(`tv-nav-${this.navFocus}`)?.focus();
  }

  focusListRow(idx: number) {
    document.getElementById(this.gridMode ? `tv-cell-${idx}` : `tv-row-${idx}`)?.focus();
  }

  @HostListener('window:keydown', ['$event'])
  onKeyDown(event: KeyboardEvent) {
    const tag = (document.activeElement as HTMLElement)?.tagName?.toLowerCase();
    if (tag === 'input') return;
    if (this.focusArea === 'nav') {
      this.handleNavKey(event);
    } else if (this.gridMode) {
      this.handleGridKey(event);
    } else {
      this.handleListKey(event);
    }
  }

  @HostListener('window:native-back')
  onNativeBack() {
    if (this.navStack.length > 0) {
      void this.goBack();
    } else if (this.showSearch) {
      this.showSearch = false;
      this.searchQuery = '';
      this.focusArea = 'nav';
      this.focusNavItem();
    } else if (this.focusArea === 'nav') {
      this.focusArea = 'list';
      this.focusListRow(this.listFocus);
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
        this.focusArea = 'list';
        this.focusListRow(this.listFocus);
        break;
      case 'Enter':
        void this.activateNav(this.navItems[this.navFocus], this.navFocus);
        break;
      case 'Escape':
      case 'BrowserBack':
        this.focusArea = 'list';
        this.focusListRow(this.listFocus);
        break;
    }
  }

  handleListKey(event: KeyboardEvent) {
    if (this.rows.length === 0) return;
    switch (event.key) {
      case 'ArrowUp':
        event.preventDefault();
        if (this.listFocus > 0) {
          this.listFocus--;
          this.viewport?.scrollToIndex(this.listFocus, 'smooth');
          this.focusListRow(this.listFocus);
        } else {
          this.focusArea = 'nav';
          this.focusNavItem();
        }
        break;
      case 'ArrowDown':
        event.preventDefault();
        if (this.listFocus < this.rows.length - 1) {
          this.listFocus++;
          if (this.listFocus > this.rows.length - PRELOAD_THRESHOLD) {
            void this.loadMoreRows();
          }
          this.viewport?.scrollToIndex(this.listFocus, 'smooth');
          this.focusListRow(this.listFocus);
        } else {
          void this.loadMoreRows();
        }
        break;
      case 'Escape':
      case 'BrowserBack':
        event.preventDefault();
        if (this.navStack.length > 0) {
          void this.goBack();
        } else if (this.showSearch) {
          this.showSearch = false;
          this.searchQuery = '';
          this.focusArea = 'nav';
          this.focusNavItem();
        }
        break;
    }
  }

  handleGridKey(event: KeyboardEvent) {
    if (this.rows.length === 0) return;
    const lastIdx = this.rows.length - 1;
    switch (event.key) {
      case 'ArrowRight':
        event.preventDefault();
        if (this.gridFocus < lastIdx) {
          this.gridFocus++;
          this.scrollGridIntoView();
        }
        break;
      case 'ArrowLeft':
        event.preventDefault();
        if (this.gridFocus > 0) {
          this.gridFocus--;
          this.scrollGridIntoView();
        } else {
          this.focusArea = 'nav';
          this.focusNavItem();
        }
        break;
      case 'ArrowDown':
        event.preventDefault();
        if (this.gridFocus + GRID_COLS <= lastIdx) {
          this.gridFocus += GRID_COLS;
          if (this.gridFocus > lastIdx - PRELOAD_THRESHOLD) {
            void this.loadMoreRows();
          }
          this.scrollGridIntoView();
        } else {
          void this.loadMoreRows();
        }
        break;
      case 'ArrowUp':
        event.preventDefault();
        if (this.gridFocus >= GRID_COLS) {
          this.gridFocus -= GRID_COLS;
          this.scrollGridIntoView();
        } else {
          this.focusArea = 'nav';
          this.focusNavItem();
        }
        break;
      case 'Escape':
      case 'BrowserBack':
        event.preventDefault();
        if (this.navStack.length > 0) {
          void this.goBack();
        }
        break;
    }
  }

  private scrollGridIntoView() {
    const rowIdx = Math.floor(this.gridFocus / GRID_COLS);
    this.viewport?.scrollToIndex(rowIdx, 'smooth');
    this.focusListRow(this.gridFocus);
  }

  ngOnDestroy() {}
}
```

- [ ] **Step 2: Run the spec to verify pure logic tests pass**

```bash
pnpm test --include="**/tv-home.component.spec.ts"
```

Expected: all tests in the spec pass. If any fail, check that property names and method signatures match exactly.

- [ ] **Step 3: Commit**

```bash
git add src/app/tv/tv-home/tv-home.component.ts
git commit -m "feat: add NavState stack, tabs, series flow, grid logic to tv-home"
```

---

## Task 3: Add grid D-pad tests and verify

**Files:**
- Modify: `src/app/tv/tv-home/tv-home.component.spec.ts`

- [ ] **Step 1: Add grid D-pad tests to the spec (inside the existing describe block)**

Add this block after the `toggleGrid` describe:

```typescript
  // --- handleGridKey ---

  describe('handleGridKey', () => {
    beforeEach(() => {
      component.rows = Array.from({ length: 12 }, (_, i) => ({ id: i } as Channel));
      component.gridMode = true;
      component.gridFocus = 0;
    });

    it('ArrowRight increments gridFocus', () => {
      component.handleGridKey(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
      expect(component.gridFocus).toBe(1);
    });

    it('ArrowRight does not exceed last index', () => {
      component.gridFocus = 11;
      component.handleGridKey(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
      expect(component.gridFocus).toBe(11);
    });

    it('ArrowLeft decrements gridFocus', () => {
      component.gridFocus = 3;
      component.handleGridKey(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
      expect(component.gridFocus).toBe(2);
    });

    it('ArrowLeft at 0 moves focus to nav', () => {
      component.gridFocus = 0;
      component.focusArea = 'list';
      component.handleGridKey(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
      expect(component.focusArea).toBe('nav');
    });

    it('ArrowDown moves gridFocus down by 5', () => {
      component.gridFocus = 1;
      component.handleGridKey(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
      expect(component.gridFocus).toBe(6);
    });

    it('ArrowDown does not move past last item', () => {
      component.gridFocus = 9; // 9 + 5 = 14 > 11
      component.handleGridKey(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
      expect(component.gridFocus).toBe(9);
    });

    it('ArrowUp moves gridFocus up by 5', () => {
      component.gridFocus = 7;
      component.handleGridKey(new KeyboardEvent('keydown', { key: 'ArrowUp' }));
      expect(component.gridFocus).toBe(2);
    });

    it('ArrowUp from first row moves focus to nav', () => {
      component.gridFocus = 3; // row 0, so 3 - 5 < 0
      component.focusArea = 'list';
      component.handleGridKey(new KeyboardEvent('keydown', { key: 'ArrowUp' }));
      expect(component.focusArea).toBe('nav');
    });
  });
```

- [ ] **Step 2: Run spec to verify grid D-pad tests pass**

```bash
pnpm test --include="**/tv-home.component.spec.ts"
```

Expected: all tests pass, including the new grid D-pad suite.

- [ ] **Step 3: Commit**

```bash
git add src/app/tv/tv-home/tv-home.component.spec.ts
git commit -m "test: add grid D-pad tests for tv-home"
```

---

## Task 4: Update tv-channel-tile — add showFavorite input

**Files:**
- Modify: `src/app/tv/tv-home/tv-channel-tile/tv-channel-tile.component.ts`
- Modify: `src/app/tv/tv-home/tv-channel-tile/tv-channel-tile.component.html`
- Modify: `src/app/tv/tv-home/tv-channel-tile/tv-channel-tile.component.spec.ts`

- [ ] **Step 1: Add showFavorite test to the existing spec**

In `tv-channel-tile.component.spec.ts`, add this test inside the existing `describe` block:

```typescript
  it('hides star when showFavorite is false even if channel.favorite is true', () => {
    component.channel = { ...channel, favorite: true };
    component.showFavorite = false;
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.tv-tile-favorite')).toBeNull();
  });
```

- [ ] **Step 2: Run spec to confirm it fails**

```bash
pnpm test --include="**/tv-channel-tile.component.spec.ts"
```

Expected: the new test fails — `showFavorite` input does not exist yet.

- [ ] **Step 3: Add `showFavorite` input to the component**

In `tv-channel-tile.component.ts`, add the input after the existing `@Input()` declarations:

```typescript
@Input() showFavorite = false;
```

Full updated component class (only the class body changes):

```typescript
export class TvChannelTileComponent {
  @Input() channel!: Channel;
  @Input() tileId!: string;
  @Input() showFavorite = false;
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

- [ ] **Step 4: Gate the star on showFavorite in the template**

In `tv-channel-tile.component.html`, change line 7:

```html
<span *ngIf="showFavorite && channel.favorite" class="tv-tile-favorite">★</span>
```

- [ ] **Step 5: Run spec to verify all tests pass**

```bash
pnpm test --include="**/tv-channel-tile.component.spec.ts"
```

Expected: all tests pass including the new one.

Note: the existing test `'shows star when channel is a favorite'` will now fail unless `showFavorite` is set to `true`. Update that test:

```typescript
  it('shows star when channel is a favorite and showFavorite is true', () => {
    component.channel = { ...channel, favorite: true };
    component.showFavorite = true;
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.tv-tile-favorite')).toBeTruthy();
  });
```

- [ ] **Step 6: Commit**

```bash
git add src/app/tv/tv-home/tv-channel-tile/tv-channel-tile.component.ts
git add src/app/tv/tv-home/tv-channel-tile/tv-channel-tile.component.html
git add src/app/tv/tv-home/tv-channel-tile/tv-channel-tile.component.spec.ts
git commit -m "feat: add showFavorite input to tv-channel-tile"
```

---

## Task 5: Update HTML template

**Files:**
- Modify: `src/app/tv/tv-home/tv-home.component.html`

- [ ] **Step 1: Replace the file content**

```html
<app-tv-splash *ngIf="memory.TvSplashVisible"></app-tv-splash>

<div class="tv-root">

  <nav class="tv-nav">
    <button
      *ngFor="let item of navItems; let i = index"
      [id]="'tv-nav-' + i"
      class="tv-nav-item"
      [class.active]="i === activeNavIndex"
      (focus)="focusArea = 'nav'; navFocus = i"
      (click)="activateNav(item, i)"
    >{{ item.label }}</button>

    <button
      *ngIf="showGridToggle"
      class="tv-grid-toggle"
      (click)="toggleGrid()"
    >{{ gridMode ? '☰ List' : '⊞ Grid' }}</button>
  </nav>

  <div *ngIf="navStack.length > 0" class="tv-breadcrumb">
    <button class="tv-back-btn" (click)="goBack()">‹</button>
    <span>{{ breadcrumb }}</span>
  </div>

  <div *ngIf="showSearch" class="tv-search-bar">
    <input
      id="tv-search"
      type="search"
      placeholder="Search channels..."
      [(ngModel)]="searchQuery"
      (keydown.enter)="onSearchInput(searchQuery)"
    />
    <button class="tv-search-confirm" (click)="onSearchInput(searchQuery)">Search</button>
  </div>

  <div *ngIf="loading" class="tv-loading">Loading…</div>

  <!-- List view -->
  <cdk-virtual-scroll-viewport
    *ngIf="!loading && !gridMode"
    [itemSize]="ROW_HEIGHT"
    class="tv-list-viewport"
  >
    <app-tv-list-row
      *cdkVirtualFor="let item of rows; trackBy: trackById; let i = index"
      [item]="item"
      [rowId]="'tv-row-' + i"
      [focused]="i === listFocus"
      [isCategory]="isItemCategory(item)"
      (focus)="focusArea = 'list'; listFocus = i"
      (activate)="onActivate($event)"
      (favoriteToggled)="toggleFavorite($event)"
    ></app-tv-list-row>

    <div *ngIf="rows.length === 0" class="tv-empty">No channels found.</div>
  </cdk-virtual-scroll-viewport>

  <!-- Grid view -->
  <cdk-virtual-scroll-viewport
    *ngIf="!loading && gridMode"
    [itemSize]="GRID_ROW_HEIGHT"
    class="tv-list-viewport"
  >
    <div
      *cdkVirtualFor="let rowItems of gridRows; let ri = index"
      class="tv-grid-row"
    >
      <app-tv-channel-tile
        *ngFor="let item of rowItems; let ci = index"
        [channel]="item"
        [tileId]="'tv-cell-' + (ri * 5 + ci)"
        [showFavorite]="false"
        [class.focused]="(ri * 5 + ci) === gridFocus"
        (focus)="focusArea = 'list'; gridFocus = ri * 5 + ci"
        (selected)="onActivate($event)"
        (favoriteToggled)="toggleFavorite($event)"
      ></app-tv-channel-tile>
    </div>

    <div *ngIf="rows.length === 0" class="tv-empty">No channels found.</div>
  </cdk-virtual-scroll-viewport>

</div>
```

- [ ] **Step 2: Commit**

```bash
git add src/app/tv/tv-home/tv-home.component.html
git commit -m "feat: update tv-home template with tabs, breadcrumb, grid view"
```

---

## Task 6: Update CSS — breadcrumb, grid toggle, grid cells

**Files:**
- Modify: `src/app/tv/tv-home/tv-home.component.css`

- [ ] **Step 1: Append new styles at the end of the file**

```css
/* --- Active tab --- */
.tv-nav-item.active {
  background: var(--tv-focus);
  color: var(--tv-bg);
  border-color: var(--tv-focus);
}

/* --- Grid toggle button --- */
.tv-grid-toggle {
  margin-left: auto;
  background: var(--tv-surface-2);
  border: 2px solid var(--tv-border);
  border-radius: 6px;
  color: var(--tv-text-dim);
  font-size: 1rem;
  padding: 0.4rem 1.2rem;
  cursor: pointer;
  outline: none;
  transition: all 0.1s;
}

.tv-grid-toggle:focus {
  border-color: var(--tv-focus);
  color: var(--tv-text);
}

/* --- Breadcrumb --- */
.tv-breadcrumb {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.5rem 2rem;
  background: var(--tv-surface);
  border-bottom: 1px solid var(--tv-border);
  color: var(--tv-text-dim);
  font-size: 1rem;
  flex-shrink: 0;
}

.tv-back-btn {
  background: transparent;
  border: none;
  color: var(--tv-focus);
  font-size: 1.8rem;
  line-height: 1;
  cursor: pointer;
  padding: 0 0.25rem;
  outline: none;
}

.tv-back-btn:focus {
  outline: 2px solid var(--tv-focus);
  border-radius: 4px;
}

/* --- Grid view --- */
.tv-grid-row {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 0.5rem;
  padding: 0.25rem 2rem;
  box-sizing: border-box;
}
```

- [ ] **Step 2: Commit**

```bash
git add src/app/tv/tv-home/tv-home.component.css
git commit -m "feat: add breadcrumb, grid toggle, and grid row styles"
```

---

## Task 7: Run full test suite and verify

- [ ] **Step 1: Run all tests**

```bash
pnpm test
```

Expected: all specs pass, including:
- `tv-home.component.spec.ts` — pure logic + grid D-pad tests
- `tv-channel-tile.component.spec.ts` — showFavorite tests
- `tv-list-row.component.spec.ts` — unchanged, should still pass

If tests fail due to import resolution or module errors, check that `RouterTestingModule` is imported from `@angular/router/testing` and `ScrollingModule` from `@angular/cdk/scrolling`.

- [ ] **Step 2: Build check (Rust not needed — just Angular)**

```bash
pnpm build
```

Expected: no TypeScript compilation errors. If there are errors, fix them before proceeding.

- [ ] **Step 3: Final commit if any fixes were needed**

```bash
git add -p
git commit -m "fix: resolve compilation issues from tv-home tab/grid feature"
```

---

## Task 8: Smoke test on device

> This task is manual — run the app and verify the feature works end-to-end.

- [ ] **Step 1: Start the app**

```bash
pnpm tauri android dev
```

- [ ] **Step 2: Verify Live tab**
  - Default tab on launch is "Live" with `active` highlight
  - Shows categories (groups) — no movies or series mixed in
  - D-pad into a category shows only live channels
  - Grid toggle appears after drilling in; toggling shows 5-column grid
  - Back button returns to category list with scroll position restored
  - Android back button works the same

- [ ] **Step 3: Verify Movies tab**
  - Switch to Movies — shows movie categories only
  - Drill in → movie list → grid toggle available
  - Favorite star visible in list view, absent in grid view

- [ ] **Step 4: Verify Series tab**
  - Switch to Series — shows series categories
  - Drill into category → series items (no favorite star, shows ›)
  - Click a series → loading indicator appears briefly, then seasons list
  - Click a season → episodes list
  - Android back pops one level each time, restoring scroll position

- [ ] **Step 5: Verify Favorites and Search**
  - Favorites shows channels across all media types (existing behaviour)
  - Grid toggle is hidden on Favorites tab
  - Search works across all types

- [ ] **Step 6: Final commit if any visual fixes were made**

```bash
git add src/app/tv/tv-home/
git commit -m "fix: tv-home smoke test visual adjustments"
```
