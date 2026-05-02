import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TvChannelTileComponent } from './tv-channel-tile.component';
import { Channel } from '../../../models/channel';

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
    const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true });
    fixture.nativeElement.querySelector('.tv-tile').dispatchEvent(event);
    expect(emitted).toEqual(channel);
  });

  it('emits favoriteToggled event on ContextMenu key', () => {
    let emitted: Channel | undefined;
    component.favoriteToggled.subscribe((c) => (emitted = c));
    const event = new KeyboardEvent('keydown', { key: 'ContextMenu', bubbles: true });
    fixture.nativeElement.querySelector('.tv-tile').dispatchEvent(event);
    expect(emitted).toEqual(channel);
  });

  it('shows star when channel is a favorite and showFavorite is true', () => {
    component.channel = { ...channel, favorite: true };
    component.showFavorite = true;
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.tv-tile-favorite')).toBeTruthy();
  });

  it('hides star when showFavorite is false even if channel.favorite is true', () => {
    component.channel = { ...channel, favorite: true };
    component.showFavorite = false;
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.tv-tile-favorite')).toBeNull();
  });
});
