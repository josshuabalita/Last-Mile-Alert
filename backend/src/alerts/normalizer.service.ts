import {
  Inject,
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { QualityChecker } from '../quality/quality-checker.service';
import { SOURCE_ADAPTERS } from '../sources/source-adapter';
import type { RawAlert, SourceAdapter } from '../sources/source-adapter';
import type { Alert } from './alert';
import { AlertStore } from './alert-store';

const POLL_INTERVAL_MS = 60_000;

@Injectable()
export class Normalizer implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(Normalizer.name);
  private timer?: NodeJS.Timeout;
  private running?: Promise<void>;

  constructor(
    @Inject(SOURCE_ADAPTERS) private readonly adapters: SourceAdapter[],
    private readonly store: AlertStore,
    private readonly qualityChecker: QualityChecker,
  ) {}

  onApplicationBootstrap() {
    void this.ingest();
    this.timer = setInterval(() => void this.ingest(), POLL_INTERVAL_MS);
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  /** Fetches all sources and saves new alerts. */
  ingest(): Promise<void> {
    // Reuse a run in progress so an alert is not saved twice.
    this.running ??= Promise.all(
      this.adapters.map((adapter) => this.ingestFrom(adapter)),
    )
      .then(() => undefined)
      .finally(() => (this.running = undefined));
    return this.running;
  }

  normalize(raw: RawAlert): Alert {
    const issuedAt = new Date(raw.issuedAt);
    if (!raw.externalId || Number.isNaN(issuedAt.getTime())) {
      throw new Error(`Invalid alert from ${raw.source}`);
    }
    return {
      ...raw,
      id: randomUUID(),
      hazard: raw.hazard.trim(),
      message: raw.message.trim(),
      guidance: raw.guidance.trim(),
      issuedAt,
    };
  }

  isDuplicate(alert: Alert): Promise<boolean> {
    return this.store.has(alert.source, alert.externalId);
  }

  /** A failing source is logged and does not stop the others. */
  private async ingestFrom(adapter: SourceAdapter): Promise<void> {
    try {
      const added: Alert[] = [];
      for (const raw of await adapter.fetch()) {
        const alert = await this.saveIfNew(raw);
        if (alert) added.push(alert);
      }
      // Checked after saving, so a slow check does not hide alerts.
      for (const alert of added) {
        const qualityReport = await this.qualityChecker.check(alert);
        await this.store.save({ ...alert, qualityReport });
      }
    } catch (error) {
      this.logger.warn(`${adapter.name} failed: ${String(error)}`);
    }
  }

  /** Returns the alert if it was new and valid. */
  private async saveIfNew(raw: RawAlert): Promise<Alert | undefined> {
    let alert: Alert;
    try {
      alert = this.normalize(raw);
    } catch (error) {
      this.logger.warn(String(error));
      return undefined;
    }
    if (await this.isDuplicate(alert)) return undefined;
    await this.store.save(alert);
    return alert;
  }
}
