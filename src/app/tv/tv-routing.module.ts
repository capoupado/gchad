import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { TvHomeComponent } from './tv-home/tv-home.component';
import { TvSetupComponent } from './tv-setup/tv-setup.component';
import { TvSettingsComponent } from './tv-settings/tv-settings.component';

const routes: Routes = [
  { path: '', component: TvHomeComponent },
  { path: 'setup', component: TvSetupComponent },
  { path: 'settings', component: TvSettingsComponent },
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule],
})
export class TvRoutingModule {}
