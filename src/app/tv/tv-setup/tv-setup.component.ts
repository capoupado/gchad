import { Component } from '@angular/core';
import { Router } from '@angular/router';
import { invoke } from '@tauri-apps/api/core';
import { Source } from '../../models/source';
import { SourceType } from '../../models/sourceType';
import { ErrorService } from '../../error.service';

@Component({
  selector: 'app-tv-setup',
  templateUrl: './tv-setup.component.html',
  styleUrl: './tv-setup.component.css',
})
export class TvSetupComponent {
  sourceType: 'm3u' | 'xtream' = 'm3u';
  name = '';
  url = '';
  username = '';
  password = '';
  loading = false;

  constructor(private router: Router, private error: ErrorService) {}

  get isValid(): boolean {
    if (!this.name.trim()) return false;
    if (this.sourceType === 'm3u') return !!this.url.trim();
    return !!(this.url.trim() && this.username.trim() && this.password.trim());
  }

  async submit() {
    if (!this.isValid || this.loading) return;
    this.loading = true;
    try {
      const source: Source = {
        name: this.name.trim(),
        url: this.url.trim(),
        username: this.username.trim() || undefined,
        password: this.password.trim() || undefined,
        source_type: this.sourceType === 'm3u' ? SourceType.M3ULink : SourceType.Xtream,
        enabled: true,
      };
      if (this.sourceType === 'm3u') {
        await invoke('get_m3u8_from_link', { source });
      } else {
        await invoke('get_xtream', { source });
      }
      await this.router.navigate(['/tv']);
    } catch (e) {
      this.error.handleError(e, 'Failed to add source');
    }
    this.loading = false;
  }

  cancel() {
    this.router.navigate(['/tv']);
  }
}
