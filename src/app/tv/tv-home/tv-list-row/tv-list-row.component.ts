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
      if (event.repeat || this.pressTimer !== null) return;
      this.pressTimer = setTimeout(() => {
        this.pressTimer = null;
      }, LONG_PRESS_MS);
    } else if (event.key === 'ArrowRight' && !this.isCategory) {
      event.preventDefault();
      event.stopPropagation();
      (document.getElementById(this.rowId + '-fav') as HTMLElement)?.focus();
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

  onFavKeyDown(event: KeyboardEvent) {
    switch (event.key) {
      case 'Enter':
        event.preventDefault();
        event.stopPropagation();
        this.favoriteToggled.emit(this.item);
        (document.getElementById(this.rowId) as HTMLElement)?.focus();
        break;
      case 'ArrowLeft':
        event.preventDefault();
        event.stopPropagation();
        (document.getElementById(this.rowId) as HTMLElement)?.focus();
        break;
    }
  }

  ngOnDestroy() {
    if (this.pressTimer !== null) {
      clearTimeout(this.pressTimer);
    }
  }
}
