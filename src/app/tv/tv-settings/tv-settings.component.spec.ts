import { ComponentFixture, TestBed } from '@angular/core/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { TvSettingsComponent } from './tv-settings.component';

describe('TvSettingsComponent', () => {
  let fixture: ComponentFixture<TvSettingsComponent>;
  let component: TvSettingsComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [TvSettingsComponent],
      imports: [RouterTestingModule],
    }).compileComponents();
    fixture = TestBed.createComponent(TvSettingsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('creates the component', () => {
    expect(component).toBeTruthy();
  });

  it('shows empty message when no sources', () => {
    component.sources = [];
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toContain('No sources');
  });
});
