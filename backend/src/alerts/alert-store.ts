import type { Alert } from './alert';

/** Alert storage, in PostgreSQL or memory. */
export abstract class AlertStore {
  /** Saves the alert unless its external ID was seen before. */
  abstract addIfNew(alert: Alert): Promise<boolean>;
  /** Changes an alert that is still stored. */
  abstract update(alert: Alert): Promise<void>;
  /** Removes ended alerts and ignores them from now on. */
  abstract remove(externalIds: string[]): Promise<void>;
  /** Newest first, without expired alerts. */
  abstract findLatest(limit: number): Promise<Alert[]>;
  abstract findById(id: string): Promise<Alert | undefined>;
  /** Includes removed alerts, newest first. */
  abstract findByExternalIds(externalIds: string[]): Promise<Alert[]>;
}
