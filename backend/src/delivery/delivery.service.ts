import { Inject, Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import CircuitBreaker from 'opossum';
import type { Alert } from '../alerts/alert';
import { isSameWarning } from '../alerts/same-warning';
import type { User } from '../users/user';
import { DELIVERY_CHANNELS, RecipientError } from './channels/delivery-channel';
import type { ChannelName, DeliveryChannel } from './channels/delivery-channel';
import type { DeliveryAttempt } from './delivery-attempt';
import { DeliveryLog } from './delivery-log';
import {
  DEFAULT_DELIVERY_OPTIONS,
  DELIVERY_OPTIONS,
  DeliveryOptions,
} from './delivery-options';
import { DeliveryJob, DeliveryQueue } from './queue/delivery-queue';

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
    private readonly queue: DeliveryQueue,
    config: ConfigService,
    @Inject(DELIVERY_OPTIONS) options: Partial<DeliveryOptions>,
  ) {
    this.options = { ...DEFAULT_DELIVERY_OPTIONS, ...options };
    // For testing failover, e.g. "web-push,email".
    this.simulatedFailures = (
      config.get<string>('SIMULATE_FAILED_CHANNELS') ?? ''
    )
      .split(',')
      .map((name) => name.trim());
    queue.process((job, attempt) => this.handle(job, attempt));
  }

  onModuleDestroy() {
    this.breakers.forEach((breaker) => breaker.shutdown());
  }

  /**
   * Queues each user on their first usable channel.
   * Earlier versions of the alert are listed newest first.
   */
  async deliver(
    alert: Alert,
    users: User[],
    earlier: Alert[] = [],
  ): Promise<void> {
    const waiting = await this.needing(alert, users, earlier);
    await Promise.all(
      waiting.map((user) => this.queueNext({ alert, user }, this.channels)),
    );
  }

  /** Skips users whose last version of this warning said the same. */
  private async needing(
    alert: Alert,
    users: User[],
    earlier: Alert[],
  ): Promise<User[]> {
    if (earlier.length === 0) return users;
    let sent: DeliveryAttempt[];
    try {
      sent = await this.log.findSent(earlier.map((old) => old.id));
    } catch (error) {
      // Sending twice is better than not at all.
      this.logger.warn(`History not read: ${String(error)}`);
      return users;
    }
    return users.filter((user) => {
      const last = earlier.find((old) =>
        sent.some((a) => a.alertId === old.id && a.userId === user.id),
      );
      return !last || !isSameWarning(last, alert);
    });
  }

  /** One attempt. Throws if the queue should retry it. */
  private async handle(job: DeliveryJob, attempt: number): Promise<void> {
    const position = this.channels.findIndex((c) => c.name === job.channel);
    const channel = this.channels[position];
    if (!channel) return;

    const breaker = this.breakerFor(channel);
    const base = {
      alertId: job.alert.id,
      userId: job.user.id,
      channel: channel.name,
    };
    try {
      await breaker.fire(job.alert, job.user);
      await this.record({ ...base, status: 'sent' });
    } catch (error) {
      await this.record({
        ...base,
        status: 'failed',
        error: error instanceof Error ? error.message : String(error),
      });
      this.logger.warn(`${channel.name} failed: ${String(error)}`);
      // No point retrying a refused contact or an open circuit.
      const retry =
        !(error instanceof RecipientError) &&
        !breaker.opened &&
        attempt < this.options.attempts;
      if (retry) throw error;
      await this.failover(job, position);
    }
  }

  /** A history problem is logged, so nothing is sent twice. */
  private async record(
    attempt: Omit<DeliveryAttempt, 'attemptedAt'>,
  ): Promise<void> {
    try {
      await this.log.record({ ...attempt, attemptedAt: new Date() });
    } catch (error) {
      this.logger.warn(`Attempt not recorded: ${String(error)}`);
    }
  }

  /** Moves on to the next channel. */
  private failover(job: DeliveryJob, position: number): Promise<void> {
    return this.queueNext(job, this.channels.slice(position + 1));
  }

  private async queueNext(
    { alert, user }: Pick<DeliveryJob, 'alert' | 'user'>,
    remaining: DeliveryChannel[],
  ): Promise<void> {
    const next = remaining.find(
      (channel) =>
        channel.canReach(user) &&
        (channel.isReady() || this.isSimulated(channel)),
    );
    if (!next) {
      // The alert is still shown on the dashboard.
      this.logger.warn(`Alert ${alert.id} not delivered to user ${user.id}`);
      return;
    }
    await this.queue.add({ alert, user, channel: next.name });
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
          errorFilter: (error: unknown) => error instanceof RecipientError,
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
