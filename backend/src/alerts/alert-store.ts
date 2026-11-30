import type { Alert } from './alert';

/** Alert storage. PostgreSQL can replace the in-memory version later. */
export abstract class AlertStore {
  abstract save(alert: Alert): Promise<void>;
  abstract has(source: string, externalId: string): Promise<boolean>;
  abstract findLatest(limit: number): Promise<Alert[]>;
  abstract findById(id: string): Promise<Alert | undefined>;
}
