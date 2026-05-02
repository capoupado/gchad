import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { RouterTestingModule } from '@angular/router/testing';
import { TvSetupComponent } from './tv-setup.component';
import { MemoryService } from '../../memory.service';

describe('TvSetupComponent', () => {
  let fixture: ComponentFixture<TvSetupComponent>;
  let component: TvSetupComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [TvSetupComponent],
      imports: [FormsModule, RouterTestingModule],
      providers: [MemoryService],
    }).compileComponents();
    fixture = TestBed.createComponent(TvSetupComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('starts with empty username and password', () => {
    expect(component.username).toBe('');
    expect(component.password).toBe('');
  });

  it('isValid is false when username is empty', () => {
    component.username = '';
    component.password = 'secret';
    expect(component.isValid).toBeFalse();
  });

  it('isValid is false when password is empty', () => {
    component.username = 'user';
    component.password = '';
    expect(component.isValid).toBeFalse();
  });

  it('isValid is true when both fields are filled', () => {
    component.username = 'user';
    component.password = 'secret';
    expect(component.isValid).toBeTrue();
  });

  it('disables submit button when isValid is false', () => {
    component.username = '';
    component.password = '';
    fixture.detectChanges();
    const btn: HTMLButtonElement = fixture.nativeElement.querySelector('button[type="submit"]');
    expect(btn.disabled).toBeTrue();
  });
});
