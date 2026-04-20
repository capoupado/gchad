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
