import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ScrollingModule } from '@angular/cdk/scrolling';
import { TvRoutingModule } from './tv-routing.module';
import { TvHomeComponent } from './tv-home/tv-home.component';
import { TvChannelTileComponent } from './tv-home/tv-channel-tile/tv-channel-tile.component';
import { TvListRowComponent } from './tv-home/tv-list-row/tv-list-row.component';
import { TvSetupComponent } from './tv-setup/tv-setup.component';
import { TvSettingsComponent } from './tv-settings/tv-settings.component';
import { TvSplashComponent } from './tv-splash/tv-splash.component';

@NgModule({
  declarations: [
    TvHomeComponent,
    TvChannelTileComponent,
    TvListRowComponent,
    TvSetupComponent,
    TvSettingsComponent,
    TvSplashComponent,
  ],
  imports: [CommonModule, FormsModule, ScrollingModule, TvRoutingModule],
})
export class TvModule {}
