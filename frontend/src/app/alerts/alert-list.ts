import { Component, DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Router } from '@angular/router';
import { SwUpdate } from '@angular/service-worker';
import { Api } from '../core/api';
import { Connection } from '../core/connection';
import { errorMessage, isNotFound } from '../core/errors';
import {
  FLAG_STYLE,
  alertTitle,
  formatTime,
  qualityFlag,
  severityStyle,
  shortTime,
  urgentFirst,
} from '../core/format';
import { distanceKm } from '../core/geo';
import type { Alert, Point } from '../core/models';
import { TYPE_LABELS } from '../core/preference-form';
import { Session } from '../core/session';
import { AlertLevel } from './alert-level';

type Tab = 'mine' | 'all';

const REFRESH_MS = 60_000;
/** An older answer must be a saved copy. */
const STALE_MS = 2 * 60_000;
/** The value is the lowest level shown, as on the card's meter. */
const LEVELS = [
  { value: 2, label: 'Moderate and up' },
  { value: 3, label: 'Severe and up' },
  { value: 4, label: 'Extreme only' },
];
/** In kilometres. 1 means inside the area. */
const DISTANCES = [
  { value: 1, label: 'In my area' },
  { value: 50, label: 'Within 50 km' },
  { value: 200, label: 'Within 200 km' },
  { value: 500, label: 'Within 500 km' },
];

/** Remembers the list while the user reads an alert. */
@Injectable({ providedIn: 'root' })
export class ListView {
  readonly tab = signal<Tab>('mine');
  readonly search = signal('');
  readonly type = signal('');
  readonly source = signal('');
  readonly level = signal(0);
  readonly within = signal(0);
  /** The card to scroll back to. */
  opened = '';
}

@Component({
  selector: 'app-alert-list',
  imports: [RouterLink, AlertLevel],
  templateUrl: './alert-list.html',
})
export class AlertList {
  private readonly api = inject(Api);
  private readonly session = inject(Session);
  private readonly router = inject(Router);
  protected readonly connection = inject(Connection);
  private readonly worker = inject(SwUpdate, { optional: true });

  protected readonly view = inject(ListView);
  protected readonly tab = this.view.tab;
  protected readonly alerts = signal<Alert[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly savedAt = signal<Date | null>(null);
  protected readonly stale = signal(false);

  protected readonly shown = computed(() => {
    const words = this.view.search().trim().toLowerCase();
    const type = this.view.type();
    const source = this.view.source();
    const level = this.view.level();
    const within = this.view.within();
    return urgentFirst(this.alerts()).filter((alert) => {
      // Like preferences, type and level never hide a mandatory alert.
      const wanted =
        alert.mandatory ||
        ((!type || alert.type === type) && severityStyle(alert.severity).level >= level);
      const km = this.km(alert);
      const near = !within || (km !== null && km <= within);
      const text = `${alertTitle(alert)} ${this.label(alert.type)} ${alert.areaName ?? ''}`;
      return (
        wanted && near && (!source || alert.source === source) && text.toLowerCase().includes(words)
      );
    });
  });
  protected readonly filtering = computed(
    () =>
      !!(this.view.search() || this.view.type() || this.view.source()) ||
      this.view.level() > 0 ||
      this.view.within() > 0,
  );
  protected readonly sources = computed(() => {
    const found = new Set(this.alerts().map((alert) => alert.source));
    if (this.view.source()) found.add(this.view.source());
    return [...found].sort();
  });
  /** The types in this list, plus the chosen one. */
  protected readonly types = computed(() => {
    const found = new Set(this.alerts().map((alert) => alert.type));
    if (this.view.type()) found.add(this.view.type());
    return [...found].sort();
  });
  protected readonly home = signal<Point | null>(null);
  protected readonly levels = LEVELS;
  protected readonly distances = DISTANCES;

  protected readonly formatTime = formatTime;
  protected readonly title = alertTitle;
  protected readonly shortTime = shortTime;
  protected readonly flag = qualityFlag;
  protected readonly flagStyle = FLAG_STYLE;

  private request = 0;

  constructor() {
    this.load();
    this.loadHome();
    const timer = setInterval(() => this.load(), REFRESH_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  protected label(type: string): string {
    return TYPE_LABELS[type] ?? type;
  }

  protected clearFilter(): void {
    this.view.search.set('');
    this.view.type.set('');
    this.view.source.set('');
    this.view.level.set(0);
    this.view.within.set(0);
  }

  private km(alert: Alert): number | null {
    const home = this.home();
    return home ? distanceKm(home.coordinates, alert.area) : null;
  }

  private scrollBack(): void {
    const id = this.view.opened;
    if (!id) return;
    this.view.opened = '';
    // Waits for the cards to be drawn.
    setTimeout(() => document.getElementById(`alert-${id}`)?.scrollIntoView?.({ block: 'center' }));
  }

  protected distance(alert: Alert): string {
    const km = this.km(alert);
    if (km === null) return '';
    return km < 1 ? 'In your area' : `${Math.round(km)} km away`;
  }

  /** Only used to show distances, so a failure is ignored. */
  private loadHome(): void {
    const userId = this.session.userId();
    if (!userId) return;
    this.api.preference(userId).subscribe({
      next: (preference) => this.home.set(preference.location),
      error: () => {},
    });
  }

  protected select(tab: Tab): void {
    if (this.tab() === tab) return;
    this.tab.set(tab);
    this.clearFilter();
    this.alerts.set([]);
    this.error.set('');
    this.savedAt.set(null);
    this.stale.set(false);
    this.load();
  }

  protected load(): void {
    const id = ++this.request;
    const userId = this.session.userId();
    const source =
      this.tab() === 'mine' && userId ? this.api.userAlerts(userId) : this.api.alerts();

    this.loading.set(true);
    source.subscribe({
      next: (response) => {
        if (id !== this.request) return;
        this.alerts.set(response.body ?? []);
        this.error.set('');
        // The server's time, which stays with a saved copy.
        const date = Date.parse(response.headers.get('Date') ?? '');
        this.savedAt.set(Number.isNaN(date) ? null : new Date(date));
        this.stale.set(Date.now() - date > STALE_MS);
        this.loading.set(false);
        this.scrollBack();
      },
      error: (err: unknown) => {
        if (id !== this.request) return;
        if (isNotFound(err) && this.tab() === 'mine') {
          this.session.clear();
          this.router.navigate(['/signup'], { queryParams: { expired: 1 } });
          return;
        }
        this.error.set(
          this.connection.online() || this.alerts().length > 0
            ? errorMessage(err)
            : 'You are offline and these alerts are not saved on this device yet.',
        );
        this.loading.set(false);
      },
    });
    this.saveOtherTab(userId);
  }

  /** Loads the hidden tab too, so the service worker has it offline. */
  private saveOtherTab(userId: string | null): void {
    if (!this.worker?.isEnabled || !this.connection.online() || !userId) return;
    const other = this.tab() === 'mine' ? this.api.alerts() : this.api.userAlerts(userId);
    other.subscribe({ error: () => {} });
  }
}
