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

type TvView = 'categories' | 'channels' | 'favorites' | 'search';

interface NavItem {
  label: string;
  view: TvView | 'settings';
}

const PAGE_SIZE = 36;
const ROW_HEIGHT = 88;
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
  view: TvView = 'categories';
  private savedCategoryFocus = 0;
  private reachedMax = false;
  private loadingMore = false;

  overlayOpen = false;
  overlayChannel: Channel | null = null;
  overlayFocus: 0 | 1 = 0;
  private focusRestoreTimer: ReturnType<typeof setTimeout> | null = null;

  readonly ROW_HEIGHT = ROW_HEIGHT;

  navItems: NavItem[] = [
    { label: 'All',       view: 'categories' },
    { label: 'Favorites', view: 'favorites' },
    { label: 'Search',    view: 'search' },
    { label: '⚙',         view: 'settings' },
  ];

  filters: Filters = {
    source_ids: [],
    view_type: ViewMode.Categories,
    media_types: [MediaType.livestream, MediaType.movie, MediaType.serie],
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

  get isCategories(): boolean {
    return this.view === 'categories' && !this.filters.group_id;
  }

  async activateNav(item: NavItem) {
    if (item.view === 'settings') {
      this.router.navigate(['/tv/settings']);
      return;
    }
    if (item.view === 'search') {
      this.showSearch = !this.showSearch;
      if (this.showSearch) {
        setTimeout(() => (document.getElementById('tv-search') as HTMLInputElement)?.focus(), 50);
      }
      return;
    }
    this.showSearch = false;
    this.searchQuery = '';
    this.filters.group_id = undefined;
    this.filters.query = undefined;
    this.view = item.view as TvView;
    this.filters.view_type = item.view === 'favorites' ? ViewMode.Favorites : ViewMode.Categories;
    await this.loadRows();
    this.focusArea = 'list';
  }

  async onSearchInput(query: string) {
    this.filters.query = query || undefined;
    this.filters.view_type = ViewMode.All;
    this.filters.group_id = undefined;
    this.view = 'search';
    await this.loadRows();
  }

  async onActivate(item: Channel) {
    if (this.isCategories) {
      this.savedCategoryFocus = this.listFocus;
      this.filters.group_id = item.id;
      this.filters.view_type = ViewMode.All;
      this.view = 'channels';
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
    try {
      if (channel.favorite) {
        await invoke('unfavorite_channel', { channel_id: channel.id });
        channel.favorite = false;
        if (this.view === 'favorites') {
          this.rows = this.rows.filter((r) => r.id !== channel.id);
          this.listFocus = Math.min(this.listFocus, Math.max(0, this.rows.length - 1));
        }
      } else {
        await invoke('favorite_channel', { channel_id: channel.id });
        channel.favorite = true;
      }
    } catch (e) {
      this.error.handleError(e, 'Failed to update favorite');
    }
  }

  onLongPress(channel: Channel) {
    this.overlayChannel = channel;
    this.overlayFocus = 0;
    this.overlayOpen = true;
  }

  closeOverlay() {
    this.overlayOpen = false;
    this.overlayChannel = null;
    this.scheduleFocusRestore();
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
    this.scheduleFocusRestore();
  }

  private scheduleFocusRestore() {
    if (this.focusRestoreTimer) clearTimeout(this.focusRestoreTimer);
    this.focusRestoreTimer = setTimeout(() => {
      this.focusRestoreTimer = null;
      this.focusListRow(this.listFocus);
    }, 50);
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

  async goBack() {
    this.view = 'categories';
    this.filters.group_id = undefined;
    this.filters.view_type = ViewMode.Categories;
    this.filters.query = undefined;
    this.showSearch = false;
    this.searchQuery = '';
    await this.loadRows(false);
    const idx = this.savedCategoryFocus;
    this.listFocus = idx;
    setTimeout(() => {
      this.viewport?.scrollToIndex(idx, 'auto');
      this.focusListRow(idx);
    }, 80);
  }

  trackById(_: number, item: Channel) {
    return item.id;
  }

  focusNavItem() {
    document.getElementById(`tv-nav-${this.navFocus}`)?.focus();
  }

  focusListRow(idx: number) {
    document.getElementById(`tv-row-${idx}`)?.focus();
  }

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
        this.activateNav(this.navItems[this.navFocus]);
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
        if (this.view === 'channels' || this.filters.group_id) {
          this.goBack();
        } else if (this.showSearch) {
          this.showSearch = false;
          this.searchQuery = '';
          this.focusArea = 'nav';
          this.focusNavItem();
        }
        break;
    }
  }

  ngOnDestroy() {
    if (this.focusRestoreTimer) clearTimeout(this.focusRestoreTimer);
  }
}
