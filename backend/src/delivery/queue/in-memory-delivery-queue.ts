import { setTimeout as delay } from 'node:timers/promises';
import { DEFAULT_DELIVERY_OPTIONS, DeliveryOptions } from '../delivery-options';
import { DeliveryJob, DeliveryQueue, JobHandler } from './delivery-queue';

/** Used without Redis. Retries are lost on restart. */
export class InMemoryDeliveryQueue extends DeliveryQueue {
  private readonly options: DeliveryOptions;
  private handler?: JobHandler;

  constructor(options: Partial<DeliveryOptions> = {}) {
    super();
    this.options = { ...DEFAULT_DELIVERY_OPTIONS, ...options };
  }

  process(handler: JobHandler): void {
    this.handler = handler;
  }

  /** Resolves once the job has finished. */
  async add(job: DeliveryJob): Promise<void> {
    for (let attempt = 1; ; attempt++) {
      try {
        await this.handler?.(job, attempt);
        return;
      } catch (error) {
        if (attempt >= this.options.attempts) throw error;
        await delay(this.options.retryDelayMs * 2 ** (attempt - 1));
      }
    }
  }
}
