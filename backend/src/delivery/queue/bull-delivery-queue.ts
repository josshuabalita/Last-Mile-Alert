import { Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Queue, Worker } from 'bullmq';
import { Redis } from 'ioredis';
import { setTimeout as delay } from 'node:timers/promises';
import { DEFAULT_DELIVERY_OPTIONS, DeliveryOptions } from '../delivery-options';
import { DeliveryJob, DeliveryQueue, JobHandler } from './delivery-queue';
import { InMemoryDeliveryQueue } from './in-memory-delivery-queue';

const REDIS_WAIT_MS = 2_000;

/** BullMQ queue in Redis, so retries survive a restart. */
export class BullDeliveryQueue
  extends DeliveryQueue
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(BullDeliveryQueue.name);
  private readonly options: DeliveryOptions;
  private readonly fallback: InMemoryDeliveryQueue;
  private readonly producer: Redis;
  private readonly queue: Queue<DeliveryJob>;
  private consumer?: Redis;
  private worker?: Worker<DeliveryJob>;
  private redisDown = false;

  constructor(
    private readonly url: string,
    options: Partial<DeliveryOptions> = {},
    private readonly name = 'delivery',
  ) {
    super();
    this.options = { ...DEFAULT_DELIVERY_OPTIONS, ...options };
    this.fallback = new InMemoryDeliveryQueue(options);
    // Fails fast, so an alert is not stuck waiting for Redis.
    this.producer = this.connect({ enableOfflineQueue: false });
    this.queue = new Queue(name, { connection: this.producer });
    this.queue.on('error', (error) => this.reportDown(error));
  }

  process(handler: JobHandler): void {
    this.fallback.process(handler);
    this.consumer = this.connect({ maxRetriesPerRequest: null });
    this.worker = new Worker<DeliveryJob>(
      this.name,
      async (job) => {
        // Dates become text in Redis.
        const { alert } = job.data;
        const revived = { ...alert, issuedAt: new Date(alert.issuedAt) };
        await handler({ ...job.data, alert: revived }, job.attemptsMade + 1);
      },
      { connection: this.consumer, concurrency: 10 },
    );
    this.worker.on('error', (error) => this.reportDown(error));
  }

  async add(job: DeliveryJob): Promise<void> {
    try {
      if (this.producer.status !== 'ready') {
        throw new Error('not connected');
      }
      await Promise.race([
        this.queue.add('send', job, {
          attempts: this.options.attempts,
          backoff: { type: 'exponential', delay: this.options.retryDelayMs },
          removeOnComplete: true,
          removeOnFail: 100,
        }),
        timeout(),
      ]);
    } catch (error) {
      // Alerts must still go out without Redis.
      this.reportDown(error);
      await this.fallback.add(job);
    }
  }

  /** Gives Redis a moment to connect at startup. */
  async onModuleInit(): Promise<void> {
    await Promise.race([this.queue.waitUntilReady(), timeout()]).catch(
      (error) => this.reportDown(error),
    );
  }

  async onModuleDestroy(): Promise<void> {
    const connected = this.producer.status === 'ready';
    await this.worker?.close(!connected);
    if (connected) await this.queue.close();
    this.producer.disconnect();
    this.consumer?.disconnect();
  }

  private connect(settings: object): Redis {
    const redis = new Redis(this.url, settings);
    redis.on('error', (error) => this.reportDown(error));
    redis.on('ready', () => {
      if (this.redisDown) this.logger.log('Redis is back');
      this.redisDown = false;
    });
    return redis;
  }

  /** Logs once per outage. */
  private reportDown(error: unknown): void {
    if (this.redisDown) return;
    this.redisDown = true;
    this.logger.warn(`Redis unavailable, using memory: ${String(error)}`);
  }
}

async function timeout(): Promise<never> {
  await delay(REDIS_WAIT_MS, undefined, { ref: false });
  throw new Error('Redis timed out');
}
