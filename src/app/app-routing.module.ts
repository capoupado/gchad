import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { SetupComponent } from './setup/setup.component';
import { HomeComponent } from './home/home.component';
import { SettingsComponent } from './settings/settings.component';
import { AndroidGuard } from './android.guard';

const routes: Routes = [
  {path: "", component: HomeComponent, canActivate: [AndroidGuard]},
  {path: "setup", component: SetupComponent},
  {path: "settings", component: SettingsComponent},
  {
    path: 'tv',
    loadChildren: () => import('./tv/tv.module').then((m) => m.TvModule),
  },
];

@NgModule({
  imports: [RouterModule.forRoot(routes)],
  exports: [RouterModule]
})
export class AppRoutingModule { }
