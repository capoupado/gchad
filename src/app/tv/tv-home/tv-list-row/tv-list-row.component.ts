import { Component, EventEmitter, HostListener, Input, Output } from '@angular/core';
import { Channel } from '../../../models/channel';

@Component({
  selector: 'app-tv-list-row',
  templateUrl: './tv-list-row.component.html',
  styleUrl: './tv-list-row.component.css',
})
export class TvListRowComponent {
  @Input() item!: Channel;
  @Input() focused = false;
  @Input() rowId = '';
  @Input() isCategory = false;
  @Output() activate = new EventEmitter<Channel>();
  @Output() favoriteToggled = new EventEmitter<Channel>();

  @HostListener('keydown', ['$event'])
  onKey(event: KeyboardEvent) {
    if (event.key === 'Enter') {
      event.preventDefault();
      event.stopPropagation();
      this.activate.emit(this.item);
    } else if (event.key === 'ContextMenu' || event.key === 'Menu') {
      event.preventDefault();
      event.stopPropagation();
      this.favoriteToggled.emit(this.item);
    }
  }
}
