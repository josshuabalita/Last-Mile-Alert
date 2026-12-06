import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, map, of } from 'rxjs';
import { Api } from '../core/api';
import { errorMessage, isNotFound } from '../core/errors';
import { alertTitle, formatTime, severityStyle } from '../core/format';
import { distanceKm } from '../core/geo';
import type { Alert, Point } from '../core/models';
import { Session } from '../core/session';
import { AlertMap } from './alert-map';

/** Longer lists of areas start folded. */
const LONG_AREA = 120;

@Component({
  selector: 'app-alert-details',
  imports: [RouterLink, AlertMap],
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
  protected readonly title = alertTitle;
  protected readonly style = severityStyle;
  protected readonly longArea = LONG_AREA;
  protected readonly allAreas = signal(false);
  protected readonly home = signal<Point | null>(null);

  protected readonly hasArea = computed(() => {
    const area = this.alert()?.area;
    return !!area && distanceKm([0, 0], area) !== null;
  });

  protected readonly guidanceMissing = computed(
    () => this.alert()?.qualityReport?.missing.includes('guidance') ?? false,
  );

  constructor() {
    // Marks the user on the map. A failure only leaves the mark off.
    const userId = this.session.userId();
    if (userId) {
      this.api.preference(userId).subscribe({
        next: (preference) => this.home.set(preference.location),
        error: () => {},
      });
    }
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
