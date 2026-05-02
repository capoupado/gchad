import { Component, EventEmitter, HostListener, Input, Output } from '@angular/core';
import { Channel } from '../../../models/channel';

@Component({
  selector: 'app-tv-channel-tile',
  templateUrl: './tv-channel-tile.component.html',
  styleUrl: './tv-channel-tile.component.css',
})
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
