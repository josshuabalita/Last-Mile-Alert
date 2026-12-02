import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api } from '../core/api';
import { errorMessage, isNotFound } from '../core/errors';
import { formatTime, severityStyle } from '../core/format';
import { areaPath } from '../core/geo';
import type { Alert } from '../core/models';

const MAP_WIDTH = 300;
const MAP_HEIGHT = 160;

@Component({
  selector: 'app-alert-details',
  imports: [RouterLink],
  templateUrl: './alert-details.html',
})
export class AlertDetails {
  private readonly api = inject(Api);

  /** From the route, /alerts/:id. */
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

  /**
   * Guidance counts as missing only when the quality report says so, because
   * the advice is often written inside the message.
   */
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
        this.alert.set(null);
        this.gone.set(isNotFound(err));
        this.error.set(errorMessage(err));
        this.loading.set(false);
      },
    });
  }
}