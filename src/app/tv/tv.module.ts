import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TvRoutingModule } from './tv-routing.module';
import { TvHomeComponent } from './tv-home/tv-home.component';
import { TvChannelTileComponent } from './tv-home/tv-channel-tile/tv-channel-tile.component';
import { TvSetupComponent } from './tv-setup/tv-setup.component';
import { TvSettingsComponent } from './tv-settings/tv-settings.component';

@NgModule({
  declarations: [
    TvHomeComponent,
    TvChannelTileComponent,
    TvSetupComponent,
    TvSettingsComponent,
  ],
  imports: [CommonModule, FormsModule, TvRoutingModule],
})
export class TvModule {}
