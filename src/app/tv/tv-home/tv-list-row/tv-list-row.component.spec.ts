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

  it('emits favoriteToggled on Menu key', () => {
    let emitted: Channel | undefined;
    component.favoriteToggled.subscribe((c) => (emitted = c));
    fixture.nativeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Menu', bubbles: true }));
    expect(emitted).toEqual(channel);
  });
});
