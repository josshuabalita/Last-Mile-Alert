import { Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { SwPush } from '@angular/service-worker';
import { Api } from '../core/api';
import { errorMessage, isNotFound } from '../core/errors';
import type { Preference } from '../core/models';
import { createPreferenceForm, fillPreferenceForm, toPreference } from '../core/preference-form';
import { Session } from '../core/session';
import { Notifications } from './notifications';
import { PreferenceFields } from './preference-fields';

@Component({
  selector: 'app-preferences',
  imports: [ReactiveFormsModule, PreferenceFields, Notifications],
  templateUrl: './preferences.html',
})
export class Preferences {
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  protected readonly session = inject(Session);
  private readonly swPush = inject(SwPush);

  protected readonly form = createPreferenceForm(inject(NonNullableFormBuilder));
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly saved = signal(false);
  protected readonly error = signal('');
  protected readonly confirmingDelete = signal(false);
  protected readonly deleting = signal(false);
  protected readonly deleteError = signal('');

  private loaded: Preference | null = null;

  constructor() {
    this.load();
  }

  protected load(): void {
    const userId = this.session.userId();
    if (!userId) return;
    this.loading.set(true);
    this.error.set('');
    this.api.preference(userId).subscribe({
      next: (preference) => {
        this.loaded = preference;
        fillPreferenceForm(this.form, preference);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        if (this.expire(err)) return;
        this.error.set(errorMessage(err));
        this.loading.set(false);
      },
    });
  }

  protected save(): void {
    const userId = this.session.userId();
    this.saved.set(false);
    this.error.set('');
    this.form.markAllAsTouched();
    if (!userId || this.form.invalid || this.saving()) return;

    this.saving.set(true);
    // Only the preference object is sent. Email and phone cannot change.
    this.api.savePreference(userId, toPreference(this.form)).subscribe({
      next: (preference) => {
        this.loaded = preference;
        fillPreferenceForm(this.form, preference);
        this.saving.set(false);
        this.saved.set(true);
      },
      error: (err: unknown) => {
        if (this.expire(err)) return;
        this.error.set(errorMessage(err));
        this.saving.set(false);
      },
    });
  }

  protected cancel(): void {
    if (this.loaded) fillPreferenceForm(this.form, this.loaded);
    this.saved.set(false);
    this.error.set('');
  }

  /** Forgets the user on this device only. */
  protected signOut(): void {
    this.leave('/signin');
  }

  protected deleteAccount(): void {
    const userId = this.session.userId();
    if (!userId || this.deleting()) return;
    this.deleting.set(true);
    this.deleteError.set('');
    this.api.deleteAccount(userId).subscribe({
      next: () => this.leave('/signup'),
      error: (err: unknown) => {
        this.deleteError.set(errorMessage(err));
        this.deleting.set(false);
      },
    });
  }

  private leave(path: string): void {
    // Stops this browser getting the old user's notifications.
    if (this.swPush.isEnabled) this.swPush.unsubscribe().catch(() => {});
    this.session.clear();
    this.router.navigate([path]);
  }

  /** A saved user ID that returns 404 means the user must sign up again. */
  private expire(err: unknown): boolean {
    if (!isNotFound(err)) return false;
    this.session.clear();
    this.router.navigate(['/signup'], { queryParams: { expired: 1 } });
    return true;
  }
}
