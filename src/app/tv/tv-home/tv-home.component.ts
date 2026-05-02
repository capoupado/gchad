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
const TARGET_TILE_PX = 280;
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

  get gridCols(): number {
    return Math.max(3, Math.floor(window.innerWidth / TARGET_TILE_PX));
  }

  get GRID_ROW_HEIGHT(): number {
    const tileWidth = window.innerWidth / this.gridCols;
    return Math.ceil(tileWidth * (9 / 16)) + 44;
  }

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
    const cols = this.gridCols;
    const result: Channel[][] = [];
    for (let i = 0; i < this.rows.length; i += cols) {
      result.push(this.rows.slice(i, i + cols));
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
      this.filters.series_id = item.url ? parseInt(item.url, 10) : undefined;
      this.filters.view_type = ViewMode.All;
      this.gridMode = false;
      this.gridFocus = 0;
      await this.loadRows();
      return;
    }
    if (item.media_type === MediaType.season) {
      this.navStack.push({ filtersSnapshot: this.cloneFilters(), listFocus: this.listFocus, label: item.name ?? '' });
      this.filters.season = item.id ?? undefined;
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

  trackByRowIndex(index: number, _: Channel[]) {
    return index;
  }

  focusNavItem() {
    const id = this.navFocus === this.navItems.length ? 'tv-grid-toggle' : `tv-nav-${this.navFocus}`;
    document.getElementById(id)?.focus();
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
      case 'ArrowRight': {
        const maxNav = this.showGridToggle ? this.navItems.length : this.navItems.length - 1;
        this.navFocus = Math.min(maxNav, this.navFocus + 1);
        this.focusNavItem();
        break;
      }
      case 'ArrowDown':
        this.focusArea = 'list';
        this.focusListRow(this.gridMode ? this.gridFocus : this.listFocus);
        break;
      case 'Enter':
        if (this.navFocus === this.navItems.length) {
          this.toggleGrid();
        } else {
          void this.activateNav(this.navItems[this.navFocus], this.navFocus);
        }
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
      case 'Enter':
        event.preventDefault();
        if (this.rows[this.gridFocus]) {
          void this.onActivate(this.rows[this.gridFocus]);
        }
        break;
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
        if (this.gridFocus + this.gridCols <= lastIdx) {
          this.gridFocus += this.gridCols;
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
        if (this.gridFocus >= this.gridCols) {
          this.gridFocus -= this.gridCols;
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
    const rowIdx = Math.floor(this.gridFocus / this.gridCols);
    this.viewport?.scrollToIndex(rowIdx, 'smooth');
    this.focusListRow(this.gridFocus);
  }

  ngOnDestroy() {}
}
