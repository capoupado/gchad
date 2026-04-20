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
    sort: 0,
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
    this.filters.group_id = undefined;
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

  async selectChannel(channel: Channel) {
    if (this.filters.view_type === ViewMode.Categories && !this.filters.group_id) {
      this.filters.group_id = channel.id;
      this.filters.page = 1;
      await this.loadChannels();
      this.focusArea = 'grid';
      this.gridFocus = 0;
      setTimeout(() => this.focusGridTile(), 50);
      return;
    }
    await this.playChannel(channel);
  }

  async playChannel(channel: Channel) {
    try {
      await invoke('plugin:exoplayer|play_tv', { url: channel.url });
      await invoke('add_last_watched', { id: channel.id });
    } catch (e) {
      this.error.handleError(e, 'Failed to play channel');
    }
  }

  async goBackFromCategory() {
    this.filters.group_id = undefined;
    this.filters.page = 1;
    await this.loadChannels();
    this.gridFocus = 0;
    setTimeout(() => this.focusGridTile(), 50);
  }

  async loadNextPage() {
    this.filters.page++;
    this.loading = true;
    try {
      const more = await invoke<Channel[]>('search', { filters: this.filters });
      if (more.length > 0) {
        this.channels = [...this.channels, ...more];
      } else {
        this.filters.page--;
      }
    } catch (e) {
      this.filters.page--;
      this.error.handleError(e, 'Failed to load more channels');
    }
    this.loading = false;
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
        else this.loadNextPage();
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
        else this.loadNextPage();
        break;
      case 'Escape':
      case 'BrowserBack':
        if (this.filters.group_id) {
          event.preventDefault();
          this.goBackFromCategory();
        }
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
