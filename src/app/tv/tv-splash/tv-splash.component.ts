import { Component, OnDestroy, OnInit } from '@angular/core';

const STATUS_MESSAGES = [
  'Reaching the server\u2026',
  'Parsing live channels\u2026',
  'Importing VOD library\u2026',
  'Indexing series\u2026',
  'Finalizing your lineup\u2026',
  'Almost there\u2026',
];

@Component({
  selector: 'app-tv-splash',
  templateUrl: './tv-splash.component.html',
  styleUrl: './tv-splash.component.css',
})
export class TvSplashComponent implements OnInit, OnDestroy {
  statusText = STATUS_MESSAGES[0];
  private msgIndex = 0;
  private timer?: ReturnType<typeof setInterval>;

  ngOnInit() {
    this.timer = setInterval(() => {
      this.msgIndex = (this.msgIndex + 1) % STATUS_MESSAGES.length;
      this.statusText = STATUS_MESSAGES[this.msgIndex];
    }, 2500);
  }

  ngOnDestroy() {
    if (this.timer) clearInterval(this.timer);
  }
}
