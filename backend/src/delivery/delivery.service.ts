import { Inject, Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { setTimeout as delay } from 'node:timers/promises';
import CircuitBreaker from 'opossum';
import type { Alert } from '../alerts/alert';
import type { User } from '../users/user';
import { DELIVERY_CHANNELS } from './channels/delivery-channel';
import type { ChannelName, DeliveryChannel } from './channels/delivery-channel';
import { DeliveryLog } from './delivery-log';

export interface DeliveryOptions {
  attempts: number;
  retryDelayMs: number;
  sendTimeoutMs: number;
  failuresToOpen: number;
  resetAfterMs: number;
}

export const DELIVERY_OPTIONS = Symbol('DELIVERY_OPTIONS');

const DEFAULTS: DeliveryOptions = {
  attempts: 3,
  retryDelayMs: 1_000,
  sendTimeoutMs: 10_000,
  failuresToOpen: 5,
  resetAfterMs: 60_000,
};

type Breaker = CircuitBreaker<[Alert, User], void>;

@Injectable()
export class DeliveryService implements OnModuleDestroy {
  private readonly logger = new Logger(DeliveryService.name);
  private readonly options: DeliveryOptions;
  private readonly simulatedFailures: string[];
  private readonly breakers = new Map<ChannelName, Breaker>();

  constructor(
    @Inject(DELIVERY_CHANNELS) private readonly channels: DeliveryChannel[],
    private readonly log: DeliveryLog,
    config: ConfigService,
    @Inject(DELIVERY_OPTIONS) options: Partial<DeliveryOptions>,
  ) {
    this.options = { ...DEFAULTS, ...options };
    // For testing failover, e.g. "web-push,email".
    this.simulatedFailures = (
      config.get<string>('SIMULATE_FAILED_CHANNELS') ?? ''
    )
      .split(',')
      .map((name) => name.trim());
  }

  onModuleDestroy() {
    this.breakers.forEach((breaker) => breaker.shutdown());
  }

  async deliver(alert: Alert, users: User[]): Promise<void> {
    await Promise.all(users.map((user) => this.failover(alert, user)));
  }

  /** Tries each channel in order until one works. */
  private async failover(alert: Alert, user: User): Promise<void> {
    const usable = this.channels.filter(
      (channel) =>
        channel.canReach(user) &&
        (channel.isReady() || this.isSimulated(channel)),
    );
    for (const channel of usable) {
      if (await this.retry(channel, alert, user)) return;
    }
    // The alert is still shown on the dashboard.
    this.logger.warn(`Alert ${alert.id} not delivered to user ${user.id}`);
  }

  private async retry(
    channel: DeliveryChannel,
    alert: Alert,
    user: User,
  ): Promise<boolean> {
    const breaker = this.breakerFor(channel);
    const base = { alertId: alert.id, userId: user.id, channel: channel.name };

    for (let attempt = 1; attempt <= this.options.attempts; attempt++) {
      try {
        await breaker.fire(alert, user);
        await this.log.record({
          ...base,
          status: 'sent',
          attemptedAt: new Date(),
        });
        return true;
      } catch (error) {
        await this.log.record({
          ...base,
          status: 'failed',
          attemptedAt: new Date(),
          error: error instanceof Error ? error.message : String(error),
        });
        this.logger.warn(`${channel.name} failed: ${String(error)}`);
        // No point retrying while the circuit is open.
        if (breaker.opened || attempt === this.options.attempts) break;
        await delay(this.options.retryDelayMs * attempt);
      }
    }
    return false;
  }

  /** Each channel has its own circuit breaker. */
  private breakerFor(channel: DeliveryChannel): Breaker {
    let breaker = this.breakers.get(channel.name);
    if (!breaker) {
      breaker = new CircuitBreaker(
        async (alert: Alert, user: User) => {
          const sent =
            !this.isSimulated(channel) && (await channel.send(alert, user));
          if (!sent) throw new Error('Send failed');
        },
        {
          timeout: this.options.sendTimeoutMs,
          volumeThreshold: this.options.failuresToOpen,
          errorThresholdPercentage: 50,
          rollingCountTimeout: 300_000,
          resetTimeout: this.options.resetAfterMs,
        },
      );
      breaker.on('open', () =>
        this.logger.warn(`${channel.name} circuit opened`),
      );
      breaker.on('close', () =>
        this.logger.log(`${channel.name} circuit closed`),
      );
      this.breakers.set(channel.name, breaker);
    }
    return breaker;
  }

  private isSimulated(channel: DeliveryChannel): boolean {
    return this.simulatedFailures.includes(channel.name);
  }
}
