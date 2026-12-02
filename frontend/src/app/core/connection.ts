import { Injectable, signal } from '@angular/core';

/** Whether the browser thinks it is online. Drives the offline notice. */
@Injectable({ providedIn: 'root' })
export class Connection {
  private readonly state = signal(typeof navigator === 'undefined' ? true : navigator.onLine);
  readonly online = this.state.asReadonly();

  constructor() {
    if (typeof window === 'undefined') return;
    window.addEventListener('online', () => this.state.set(true));
    window.addEventListener('offline', () => this.state.set(false));
  }
}