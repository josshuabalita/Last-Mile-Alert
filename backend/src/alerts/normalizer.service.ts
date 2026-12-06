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
/** Searched at startup for unfinished alerts. */
const RESUME_LIMIT = 1000;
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
  /** For each new alert, the external IDs of the ones it replaces. */
  private readonly replaced = new Map<string, string[]>();

  constructor(
    @Inject(SOURCE_ADAPTERS) private readonly adapters: SourceAdapter[],
    private readonly store: AlertStore,
    private readonly qualityChecker: QualityChecker,
    private readonly relevanceFilter: RelevanceFilter,
    private readonly delivery: DeliveryService,
  ) {}

  onApplicationBootstrap() {
    void this.start();
    this.timer = setInterval(() => void this.ingest(), POLL_INTERVAL_MS);
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  /** Finishes alerts left by the last run while fetching new ones. */
  async start(): Promise<void> {
    // Read before fetching, so no alert is handled twice.
    const unfinished = await this.findUnchecked();
    void this.ingest();
    await this.checkAndSend(unfinished);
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
    const added: Alert[] = [];
    try {
      for (const raw of await adapter.fetch()) {
        const alert = await this.saveIfNew(raw);
        if (alert) added.push(alert);
      }
    } catch (error) {
      this.logger.warn(`${adapter.name} failed: ${String(error)}`);
    }
    // Alerts saved before a failure are still sent.
    await this.checkAndSend(added);
  }

  private async checkAndSend(alerts: Alert[]): Promise<void> {
    // Mandatory alerts go first, then the most severe.
    const urgent = [...alerts].sort(
      (a, b) =>
        Number(b.mandatory ?? false) - Number(a.mandatory ?? false) ||
        URGENCY.indexOf(a.severity) - URGENCY.indexOf(b.severity),
    );
    // Checked after saving, so a slow check does not hide alerts.
    for (const alert of urgent) {
      try {
        // It may have been replaced while waiting.
        if (!(await this.store.findById(alert.id))) continue;
        const qualityReport = await this.qualityChecker.check(alert);
        const checked = { ...alert, qualityReport };
        await this.store.update(checked);
        await this.dispatch(checked);
      } catch (error) {
        this.logger.warn(`Alert ${alert.id} not processed: ${String(error)}`);
      } finally {
        this.replaced.delete(alert.id);
      }
    }
  }

  /** Alerts saved but never checked or sent. */
  private async findUnchecked(): Promise<Alert[]> {
    try {
      const alerts = await this.store.findLatest(RESUME_LIMIT);
      return alerts.filter((alert) => !alert.qualityReport);
    } catch (error) {
      this.logger.warn(`Could not read stored alerts: ${String(error)}`);
      return [];
    }
  }

  /** Sends the alert to the users it matches. */
  private async dispatch(alert: Alert): Promise<void> {
    const logFailure = (error: unknown) =>
      this.logger.warn(`Delivery of ${alert.id} failed: ${String(error)}`);
    try {
      const users = await this.relevanceFilter.matchUsers(alert);
      if (users.length === 0) return;
      const earlier = await this.findEarlier(alert);
      // Not awaited, so retries do not delay the next alert.
      this.delivery.deliver(alert, users, earlier).catch(logFailure);
    } catch (error) {
      logFailure(error);
    }
  }

  /** Older versions of this alert. Without them, it is simply sent. */
  private async findEarlier(alert: Alert): Promise<Alert[]> {
    const ids = this.replaced.get(alert.id);
    if (!ids) return [];
    try {
      return await this.store.findByExternalIds(ids);
    } catch (error) {
      this.logger.warn(`Could not read older alerts: ${String(error)}`);
      return [];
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
    if (!(await this.store.addIfNew(alert))) return undefined;
    if (raw.replaces?.length) {
      this.replaced.set(alert.id, raw.replaces);
    }
    return alert;
  }
}
