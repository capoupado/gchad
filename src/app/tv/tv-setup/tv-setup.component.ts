import { Component } from '@angular/core';
import { Router } from '@angular/router';
import { invoke } from '@tauri-apps/api/core';
import { Source } from '../../models/source';
import { SourceType } from '../../models/sourceType';
import { MemoryService } from '../../memory.service';

const GIGACHAD_URL = 'https://gigachadtv.in';

@Component({
  selector: 'app-tv-setup',
  templateUrl: './tv-setup.component.html',
  styleUrl: './tv-setup.component.css',
})
export class TvSetupComponent {
  readonly serverUrl = GIGACHAD_URL;
  username = '';
  password = '';
  errorMsg = '';

  constructor(private router: Router, public memory: MemoryService) {}

  get isValid(): boolean {
    return !!(this.username.trim() && this.password.trim());
  }

  async submit() {
    if (!this.isValid || this.memory.TvSplashVisible) return;
    this.errorMsg = '';
    const suffix = Math.random().toString(36).slice(2, 6);
    const source: Source = {
      name: `gigachadtv-${this.username.trim()}-${suffix}`,
      url: GIGACHAD_URL,
      username: this.username.trim(),
      password: this.password.trim(),
      source_type: SourceType.Xtream,
      enabled: true,
    };
    this.memory.showTvSplash();
    try {
      await invoke('get_xtream', { source });
      await this.router.navigate(['/tv'], { replaceUrl: true });
    } catch (e: any) {
      this.errorMsg = typeof e === 'string' ? e : (e?.message ?? 'Failed to sign in. Check your credentials.');
    } finally {
      this.memory.hideTvSplash();
    }
  }
}
