import {
  Inject,
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { DeliveryService } from '../delivery/delivery.service';
import { RelevanceFilter } from '../relevance/relevance-filter.service';
import { QualityChecker } from '../quality/quality-checker.service';
import { SOURCE_ADAPTERS } from '../sources/source-adapter';
import type { RawAlert, SourceAdapter } from '../sources/source-adapter';
import type { Alert, Severity } from './alert';
import { AlertStore } from './alert-store';

const POLL_INTERVAL_MS = 60_000;
const URGENCY: Severity[] = [
  'Extreme',
  'Severe',
  'Moderate',
  'Minor',
  'Unknown',
];

@Injectable()
export class Normalizer implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(Normalizer.name);
  private timer?: NodeJS.Timeout;
  private readonly running = new Map<SourceAdapter, Promise<void>>();

  constructor(
    @Inject(SOURCE_ADAPTERS) private readonly adapters: SourceAdapter[],
    private readonly store: AlertStore,
    private readonly qualityChecker: QualityChecker,
    private readonly relevanceFilter: RelevanceFilter,
    private readonly delivery: DeliveryService,
  ) {}

  onApplicationBootstrap() {
    void this.ingest();
    this.timer = setInterval(() => void this.ingest(), POLL_INTERVAL_MS);
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  /** Fetches all sources and saves new alerts. */
  async ingest(): Promise<void> {
    await Promise.all(
      this.adapters.map((adapter) => {
        // A slow source does not hold back the others.
        let run = this.running.get(adapter);
        if (!run) {
          run = this.ingestFrom(adapter).finally(() =>
            this.running.delete(adapter),
          );
          this.running.set(adapter, run);
        }
        return run;
      }),
    );
  }

  normalize(raw: RawAlert): Alert {
    const issuedAt = new Date(raw.issuedAt);
    if (!raw.externalId || Number.isNaN(issuedAt.getTime())) {
      throw new Error(`Invalid alert from ${raw.source}`);
    }
    const { replaces: _, cancelled: __, expiresAt, ...fields } = raw;
    return {
      ...fields,
      id: randomUUID(),
      hazard: raw.hazard.trim(),
      message: raw.message.trim(),
      guidance: raw.guidance.trim(),
      issuedAt,
      expiresAt: expiresAt ? new Date(expiresAt) : undefined,
    };
  }

  /** A failing source is logged and does not stop the others. */
  private async ingestFrom(adapter: SourceAdapter): Promise<void> {
    try {
      const added: Alert[] = [];
      for (const raw of await adapter.fetch()) {
        const alert = await this.saveIfNew(raw);
        if (alert) added.push(alert);
      }
      // The most severe alerts are checked and sent first.
      added.sort(
        (a, b) => URGENCY.indexOf(a.severity) - URGENCY.indexOf(b.severity),
      );
      // Checked after saving, so a slow check does not hide alerts.
      for (const alert of added) {
        // It may have been replaced while waiting.
        if (!(await this.store.findById(alert.id))) continue;
        const qualityReport = await this.qualityChecker.check(alert);
        const checked = { ...alert, qualityReport };
        await this.store.update(checked);
        await this.dispatch(checked);
      }
    } catch (error) {
      this.logger.warn(`${adapter.name} failed: ${String(error)}`);
    }
  }

  /** Sends the alert to the users it matches. */
  private async dispatch(alert: Alert): Promise<void> {
    const logFailure = (error: unknown) =>
      this.logger.warn(`Delivery of ${alert.id} failed: ${String(error)}`);
    try {
      const users = await this.relevanceFilter.matchUsers(alert);
      if (users.length === 0) return;
      // Not awaited, so retries do not delay the next alert.
      this.delivery.deliver(alert, users).catch(logFailure);
    } catch (error) {
      logFailure(error);
    }
  }

  /** Returns the alert if it was new, valid and still active. */
  private async saveIfNew(raw: RawAlert): Promise<Alert | undefined> {
    let alert: Alert;
    try {
      alert = this.normalize(raw);
    } catch (error) {
      this.logger.warn(String(error));
      return undefined;
    }
    if (raw.replaces?.length) {
      await this.store.remove(raw.replaces);
    }
    if (raw.cancelled) {
      await this.store.remove([raw.externalId]);
      return undefined;
    }
    return (await this.store.addIfNew(alert)) ? alert : undefined;
  }
}
