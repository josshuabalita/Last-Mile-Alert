import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { SwPush } from '@angular/service-worker';
import { firstValueFrom } from 'rxjs';
import { Api } from '../core/api';
import { isNotFound } from '../core/errors';
import { Session } from '../core/session';

type State = 'off' | 'working' | 'on' | 'unavailable' | 'denied' | 'not-set-up' | 'error';

@Component({
  selector: 'app-notifications',
  templateUrl: './notifications.html',
  host: { class: 'block' },
})
export class Notifications {
  private readonly api = inject(Api);
  private readonly session = inject(Session);
  private readonly swPush = inject(SwPush);

  protected readonly state = signal<State>(this.swPush.isEnabled ? 'off' : 'unavailable');

  constructor() {
    if (this.swPush.isEnabled) {
      this.swPush.subscription
        .pipe(takeUntilDestroyed())
        .subscribe((subscription) => subscription && this.state.set('on'));
    }
  }

  protected async enable(): Promise<void> {
    const userId = this.session.userId();
    if (!userId || this.state() === 'working') return;

    this.state.set('working');
    try {
      const { publicKey } = await firstValueFrom(this.api.pushPublicKey());
      const subscription = await this.swPush.requestSubscription({ serverPublicKey: publicKey });
      await firstValueFrom(this.api.savePushSubscription(userId, subscription.toJSON()));
      this.state.set('on');
    } catch (error) {
      if (isNotFound(error)) {
        this.state.set('not-set-up');
      } else if (error instanceof Error && error.name === 'NotAllowedError') {
        this.state.set('denied');
      } else {
        this.state.set('error');
      }
    }
  }
}
