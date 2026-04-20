import { Injectable } from '@angular/core';
import { CanActivate, Router, UrlTree } from '@angular/router';
import { invoke } from '@tauri-apps/api/core';

@Injectable({ providedIn: 'root' })
export class AndroidGuard implements CanActivate {
  constructor(private router: Router) {}

  async canActivate(): Promise<boolean | UrlTree> {
    const isAndroid = await invoke<boolean>('is_android');
    if (isAndroid) {
      return this.router.createUrlTree(['/tv']);
    }
    return true;
  }
}
