import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { invoke } from '@tauri-apps/api/core';
import { Source } from '../../models/source';
import { ErrorService } from '../../error.service';

@Component({
  selector: 'app-tv-settings',
  templateUrl: './tv-settings.component.html',
  styleUrl: './tv-settings.component.css',
})
export class TvSettingsComponent implements OnInit {
  sources: Source[] = [];

  constructor(private router: Router, private error: ErrorService) {}

  async ngOnInit() {
    await this.loadSources();
  }

  async loadSources() {
    try {
      this.sources = await invoke<Source[]>('get_sources');
    } catch (e) {
      this.error.handleError(e, 'Failed to load sources');
    }
  }

  async toggleSource(source: Source) {
    try {
      await invoke('toggle_source', { value: !source.enabled, source_id: source.id });
      source.enabled = !source.enabled;
    } catch (e) {
      this.error.handleError(e, 'Failed to toggle source');
    }
  }

  async deleteSource(source: Source) {
    try {
      await invoke('delete_source', { id: source.id });
      this.sources = this.sources.filter((s) => s.id !== source.id);
    } catch (e) {
      this.error.handleError(e, 'Failed to delete source');
    }
  }

  addSource() {
    this.router.navigate(['/tv/setup']);
  }

  back() {
    this.router.navigate(['/tv']);
  }
}
