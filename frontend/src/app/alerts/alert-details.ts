import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, map, of } from 'rxjs';
import { Api } from '../core/api';
import { errorMessage, isNotFound } from '../core/errors';
import { formatTime, severityStyle } from '../core/format';
import { areaPath } from '../core/geo';
import type { Alert } from '../core/models';
import { Session } from '../core/session';

const MAP_WIDTH = 300;
const MAP_HEIGHT = 160;

@Component({
  selector: 'app-alert-details',
  imports: [RouterLink],
  templateUrl: './alert-details.html',
})
export class AlertDetails {
  private readonly api = inject(Api);
  private readonly session = inject(Session);

  readonly id = input.required<string>();

  protected readonly alert = signal<Alert | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly gone = signal(false);

  protected readonly formatTime = formatTime;
  protected readonly style = severityStyle;
  protected readonly mapWidth = MAP_WIDTH;
  protected readonly mapHeight = MAP_HEIGHT;

  protected readonly shape = computed(() => areaPath(this.alert()?.area, MAP_WIDTH, MAP_HEIGHT));

  protected readonly guidanceMissing = computed(
    () => this.alert()?.qualityReport?.missing.includes('guidance') ?? false,
  );

  constructor() {
    effect(() => {
      const id = this.id();
      untracked(() => this.load(id));
    });
  }

  protected load(id = this.id()): void {
    this.loading.set(true);
    this.error.set('');
    this.gone.set(false);
    this.api.alert(id).subscribe({
      next: (alert) => {
        if (id !== this.id()) return;
        this.alert.set(alert);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        if (id !== this.id()) return;
        if (isNotFound(err)) {
          this.gone.set(true);
          this.show(null, errorMessage(err));
          return;
        }
        this.findSaved(id).subscribe((saved) => {
          if (id !== this.id()) return;
          this.show(saved, saved ? '' : errorMessage(err));
        });
      },
    });
  }

  private show(alert: Alert | null, error: string): void {
    this.alert.set(alert);
    this.error.set(error);
    this.loading.set(false);
  }

  /** The saved lists hold whole alerts, so an unopened one still shows offline. */
  private findSaved(id: string) {
    const userId = this.session.userId();
    const lists = [this.api.alerts(), ...(userId ? [this.api.userAlerts(userId)] : [])];
    return forkJoin(
      lists.map((list) =>
        list.pipe(
          map((response) => response.body?.find((alert) => alert.id === id)),
          catchError(() => of(undefined)),
        ),
      ),
    ).pipe(map((found) => found.find((alert) => alert !== undefined) ?? null));
  }
}
