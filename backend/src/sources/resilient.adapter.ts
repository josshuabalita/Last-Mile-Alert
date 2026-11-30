import { Logger } from '@nestjs/common';
import { setTimeout as delay } from 'node:timers/promises';
import CircuitBreaker from 'opossum';
import type { RawAlert, SourceAdapter } from './source-adapter';

export interface ResilienceOptions {
  attempts: number;
  retryDelayMs: number;
  failuresToOpen: number;
  resetAfterMs: number;
}

const DEFAULTS: ResilienceOptions = {
  attempts: 3,
  retryDelayMs: 1_000,
  failuresToOpen: 3,
  resetAfterMs: 120_000,
};

/** Adds retries and a circuit breaker to any source adapter. */
export class ResilientAdapter implements SourceAdapter {
  private readonly logger = new Logger(ResilientAdapter.name);
  private readonly options: ResilienceOptions;
  private readonly breaker: CircuitBreaker<[], RawAlert[]>;

  constructor(
    private readonly adapter: SourceAdapter,
    options: Partial<ResilienceOptions> = {},
  ) {
    this.options = { ...DEFAULTS, ...options };
    this.breaker = new CircuitBreaker(() => this.fetchWithRetry(), {
      timeout: false, // adapters set their own timeout
      volumeThreshold: this.options.failuresToOpen,
      errorThresholdPercentage: 50,
      rollingCountTimeout: 300_000,
      resetTimeout: this.options.resetAfterMs,
    });
    this.breaker.on('open', () =>
      this.logger.warn(`${this.name} circuit opened`),
    );
    this.breaker.on('close', () =>
      this.logger.log(`${this.name} circuit closed`),
    );
  }

  get name(): string {
    return this.adapter.name;
  }

  /** Fails immediately while the circuit is open. */
  fetch(): Promise<RawAlert[]> {
    return this.breaker.fire();
  }

  shutdown(): void {
    this.breaker.shutdown();
  }

  private async fetchWithRetry(): Promise<RawAlert[]> {
    for (let attempt = 1; ; attempt++) {
      try {
        return await this.adapter.fetch();
      } catch (error) {
        if (attempt >= this.options.attempts) throw error;
        // Wait longer after each failure.
        await delay(this.options.retryDelayMs * attempt);
      }
    }
  }
}
