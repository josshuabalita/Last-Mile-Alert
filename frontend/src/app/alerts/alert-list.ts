import { Component, DestroyRef, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Router } from '@angular/router';
import { Api } from '../core/api';
import { Connection } from '../core/connection';
import { errorMessage, isNotFound } from '../core/errors';
import { FLAG_STYLE, formatTime, qualityFlag, severityStyle } from '../core/format';
import type { Alert } from '../core/models';
import { Session } from '../core/session';

type Tab = 'mine' | 'all';

/** How often the list checks for new alerts while the page is open. */
const REFRESH_MS = 60_000;

@Component({
  selector: 'app-alert-list',
  imports: [RouterLink],
  templateUrl: './alert-list.html',
})
export class AlertList {
  private readonly api = inject(Api);
  private readonly session = inject(Session);
  private readonly router = inject(Router);
  protected readonly connection = inject(Connection);

  protected readonly tab = signal<Tab>('mine');
  protected readonly alerts = signal<Alert[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly savedAt = signal<Date | null>(null);

  protected readonly formatTime = formatTime;
  protected readonly flag = qualityFlag;
  protected readonly flagStyle = FLAG_STYLE;
  protected readonly style = severityStyle;

  /** Ignores an answer that arrives after the user switched tabs. */
  private request = 0;

  constructor() {
    this.load();
    const timer = setInterval(() => this.load(), REFRESH_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  protected select(tab: Tab): void {
    if (this.tab() === tab) return;
    this.tab.set(tab);
    this.alerts.set([]);
    this.load();
  }

  protected load(): void {
    const id = ++this.request;
    const userId = this.session.userId();
    const source =
      this.tab() === 'mine' && userId ? this.api.userAlerts(userId) : this.api.alerts();

    this.loading.set(true);
    source.subscribe({
      next: (alerts) => {
        if (id !== this.request) return;
        this.alerts.set(alerts);
        this.error.set('');
        this.savedAt.set(new Date());
        this.loading.set(false);
      },
      error: (err: unknown) => {
        if (id !== this.request) return;
        if (isNotFound(err) && this.tab() === 'mine') {
          // The backend does not know this user any more, for example after a reset.
          this.session.clear();
          this.router.navigate(['/signup'], { queryParams: { expired: 1 } });
          return;
        }
        this.error.set(errorMessage(err));
        this.loading.set(false);
      },
    });
  }
}